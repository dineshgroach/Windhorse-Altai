"""Pack the selected Mongolian performances into the offline game's mono audio sprite."""
from pathlib import Path
from array import array
import math
import os
import subprocess
import wave
import json

base = Path(__file__).resolve().parent
project = base.parents[1]
# Each source take has nine separated cues, spaced 2.5 s apart.
# Omit unclear readings. The last column is a call to a falling horse.
roles = [
    ("Player", [0, 1, 2, 3, 4, 5, 6, 7]),
    ("Altan", [0, 1, 2, 3, 4, 5, 7]),
    ("Saran", [0, 1, 2, 3, 4, 5, 7]),
    ("Temur", [0, 1, 2, 3, 4, 5, 7]),
    None,
    ("Erdene", [0, 1, 2, 3, 4, 5, 7, 8]),
]
tags = ['hit', 'hit', 'block', 'block', 'win', 'win', 'loss', 'loss', 'horse']
rate = 48000
mix = array("h")
cues = []
for role in roles:
    if not role:
        cues.append(None)
        continue
    name, lines = role
    with wave.open(str(base.parent / "originals" / "voices" / (name + ".wav"))) as wav:
        assert (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) == (rate, 2, 2)
        raw = array("h", wav.readframes(wav.getnframes()))
    table = {}
    cues.append(table)
    for line in lines:
        start = line * 5 * rate
        take = raw[start:start+5*rate]
        samples = [(a+b)//2 for a,b in zip(take[::2],take[1::2])]
        energies = [sum(x*x for x in samples[j:j+480]) / 480 for j in range(0,len(samples),480)]
        active = [j for j, power in enumerate(energies) if power > max(energies) * 0.0004]
        left = max(0, (active[0]-6)*480)
        right = min(len(samples), (active[-1]+12)*480)
        samples = samples[left:right]
        # Match the energy of voiced syllables with enough headroom for shouts.
        syllables = [power for power in energies if power > max(energies)*0.02]
        gain = min(28300/max(map(abs,samples)),4400/math.sqrt(sum(syllables)/len(syllables)))
        mix.extend([0] * 4800)
        table.setdefault(tags[line], []).append([round(len(mix)/rate,3),round(len(samples)/rate,3)])
        mix.extend(round(gain*s*min(1,j/720,(len(samples)-1-j)/1728)) for j,s in enumerate(samples))
        print(name, tags[line], round(left/rate,2),round(right/rate,2))
mix.extend([0]*4800)
subprocess.run([os.getenv('FFMPEG','ffmpeg'), '-v','error','-y','-f','s16le','-ar',str(rate),'-ac','1','-i','pipe:0','-codec:a','libmp3lame','-q:a','2',str(project/'assets'/'voices.mp3')],input=mix.tobytes(),check=True)
(project/'src'/'voice-cues.json').write_text(json.dumps(cues, separators=(',', ':'))+'\n')
