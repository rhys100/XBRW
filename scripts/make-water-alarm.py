"""Makes assets/sounds/water-alarm.wav.

Fork-only. The sound is original: three rising notes (E5, G5, B5), each a sine
with two quiet overtones and a fast fade, written out sample by sample below.
Nothing is sampled from anywhere, so there is no licence to state. The quiet
tail is part of the file so that a plain loop rings about every 2.6 seconds.

Run from the repo root: python scripts/make-water-alarm.py
"""
import math
import struct
import wave

RATE = 22050
NOTES = [(659.25, 0.00), (783.99, 0.22), (987.77, 0.44)]
LENGTH = 2.6

n = int(RATE * LENGTH)
out = [0.0] * n
for freq, start in NOTES:
    s0 = int(start * RATE)
    for i in range(int(0.9 * RATE)):
        t = i / RATE
        env = min(1.0, t / 0.008) * math.exp(-t * 5.0)
        v = (math.sin(2 * math.pi * freq * t) + 0.35 * math.sin(2 * math.pi * 2 * freq * t)
             + 0.12 * math.sin(2 * math.pi * 3 * freq * t))
        if s0 + i < n:
            out[s0 + i] += 0.55 * env * v
peak = max(abs(x) for x in out)
with wave.open("assets/sounds/water-alarm.wav", "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(RATE)
    w.writeframes(b"".join(struct.pack("<h", int(x / peak * 0.89 * 32767)) for x in out))
