"""The demo movie's soundtrack: a short original piece, synthesised here, so it is ours to publish (D-276)."""

import math
import struct
import wave
from pathlib import Path

RATE = 48000
BEAT = 0.5
# Four bars of soft chords (MIDI notes) with a melody on top; it loops under the whole video.
CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
MELODY = [76, 72, 69, 72, 77, 72, 69, 65, 76, 72, 67, 64, 74, 71, 67, 71]


def tone(frequency: float, at: float, length: float) -> float:
    envelope = min(1.0, at / 0.02) * min(1.0, (length - at) / 0.15)
    return envelope * (math.sin(2 * math.pi * frequency * at) + 0.25 * math.sin(4 * math.pi * frequency * at))


def pitch(note: int) -> float:
    return 440.0 * 2 ** ((note - 69) / 12)


def write(path: Path, seconds: int) -> None:
    """The loop repeated to `seconds`."""
    bar = 4 * BEAT
    samples = []
    for number in range(int(len(CHORDS) * bar * RATE)):
        time = number / RATE
        chord = CHORDS[int(time / bar)]
        value = sum(tone(pitch(note), time % bar, bar) for note in chord) * 0.09
        value += tone(pitch(MELODY[int(time / BEAT)]), time % BEAT, BEAT) * 0.16
        samples.append(int(max(-1.0, min(1.0, value)) * 32767))
    with wave.open(str(path), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        loop = struct.pack(f"<{len(samples)}h", *samples)
        total = seconds * RATE * 2
        file.writeframes((loop * (total // len(loop) + 1))[:total])
