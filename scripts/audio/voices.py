#!/usr/bin/env python3
"""Voices of the game: the announcer and the soldiers, spoken by Supertonic 3 (offline speech synthesis, free).

  pip install sherpa-onnx faster-whisper numpy soundfile scipy pyworld "setuptools<80"        (ffmpeg too)
  python voices.py say  <model dir> <whisper dir> <work dir> [voice ...]   one .wav per line, each one checked by ear (Whisper)
  python voices.py pack <work dir> [voice ...]                               -> public/assets/audio/voices/*.mp3 + src/audio/voiceSprites.json

Texts: lines.json. Model dir: unpack.mjs. The synthesis is random: a line that Whisper does not understand is said again.
"""
import difflib, json, re, subprocess, sys, unicodedata
from pathlib import Path
import numpy as np
import soundfile as sf

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
LINES = json.loads((HERE / 'lines.json').read_text())
# voice -> (lines, speaker of the model, speed, pitch of the shout in Hz, effort 0..1). The announcer is a deep voice on the radio,
# the soldiers shout higher. The model only speaks calmly: shout() turns its voice into the one of a man under fire.
VOICES = {
    'announcer': ('announcer', 9, 1.18, 165, 0.85), 'announcer2': ('announcer2', 9, 1.18, 165, 0.85),  # 2: added later, in a file of its own
    'soldier0': ('soldier', 5, 1.2, 255, 1.0), 'soldier1': ('soldier', 6, 1.15, 215, 1.0), 'soldier2': ('soldier', 8, 1.2, 228, 1.0),
    'soldier3': ('soldier', 7, 1.12, 190, 1.0), 'soldier4': ('soldier', 9, 1.2, 178, 1.0),
}
RATE = 24000
TRIES = 5
DIGITS = {'10': 'ten', '30': 'thirty', '1': 'one'}


def plain(s):
    s = unicodedata.normalize('NFD', s.lower())
    words = ''.join(c if c.isalnum() else '' if c in "'\u2019" else ' ' for c in s if not unicodedata.combining(c)).split()
    words = [DIGITS.get(w, w) for w in words]
    n = len(words) // 2
    return ' '.join(words[:n] if n and words[:n] == words[n:] else words)  # "Contact! Contact!" is often heard once


def shout(x, rate, pitch, k):
    """vocal effort: higher and wider melody, unsteady, first formant raised, energy moved from the low end to 1-4 kHz, some rasp"""
    import pyworld as pw
    x = x.astype(np.float64)
    f, t = pw.dio(x, rate, f0_floor=60, f0_ceil=400)
    f = pw.stonemask(x, f, t, rate)
    sp, ap = pw.cheaptrick(x, f, t, rate), pw.d4c(x, f, t, rate)
    v = f > 0
    mean = np.exp(np.log(f[v]).mean())
    f[v] = pitch * (f[v] / mean) ** (1 + 0.5 * k) * (1 + 0.02 * k * np.convolve(np.random.randn(v.sum()), np.ones(3) / 3, 'same')[:v.sum()])
    bins = np.arange(sp.shape[1])
    hz = bins * rate / 2 / bins[-1]
    src = bins / (1 + 0.10 * k * np.exp(-(hz / 1500) ** 2) + 0.03 * k)
    sp = np.array([np.exp(np.interp(src, bins, np.log(row + 1e-16))) for row in sp])
    slope = np.interp(np.log2(np.maximum(hz, 50) / 500), [-3, 0, 1, 2.5, 3.5, 5], np.array([-9, 0, 6, 11, 8, 3]) * k)
    return pw.synthesize(f, sp * 10 ** (slope / 10), np.clip(ap + 0.12 * k * np.clip(hz / 8000, 0, 1), 0, 1), rate).astype(np.float32)


def trim(x, rate, floor=0.02):
    """cut the silence at both ends, short fades"""
    n = rate // 100
    env = np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same'))
    loud = np.flatnonzero(env > floor * env.max())
    x = x[max(0, loud[0] - rate // 50): loud[-1] + rate // 14].copy()
    f = rate // 125
    x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
    return x


def say(model, whisper, work, names):
    import sherpa_onnx as so
    from faster_whisper import WhisperModel
    from scipy.signal import resample_poly
    m = Path(model)
    tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=1, supertonic=so.OfflineTtsSupertonicModelConfig(
        *(str(m / f) for f in ('duration_predictor.onnx', 'text_encoder.onnx', 'vector_estimator.onnx', 'vocoder.onnx', 'tts.json', 'unicode_indexer.bin', 'voice.bin'))))))
    ear = WhisperModel(whisper, device='cpu', compute_type='int8', cpu_threads=1)

    def speak(name, text):
        _, sid, speed, pitch, effort = VOICES[name]
        g = so.GenerationConfig(); g.sid = sid; g.num_steps = 10; g.speed = speed; g.extra = {'lang': 'en'}
        a = tts.generate(text, g)
        return trim(shout(np.array(a.samples, dtype=np.float32), a.sample_rate, pitch, effort), a.sample_rate), a.sample_rate

    def listen(clips):
        """what Whisper hears in each clip: they are put end to end, up to 28 s at a time (it always works on 30 s)"""
        heard, i = [], 0
        while i < len(clips):
            track, at, slots = [], 0.0, []
            while i < len(clips) and at + len(clips[i][0]) / clips[i][1] < 27:
                h = np.pad(resample_poly(clips[i][0], 160, clips[i][1] // 100), (12000, 16000)).astype(np.float32)
                slots.append([at, at + len(h) / 16000, '']); track.append(h); at += len(h) / 16000; i += 1
            for seg in ear.transcribe(np.concatenate(track), language='en', beam_size=2, condition_on_previous_text=False, word_timestamps=True)[0]:
                for w in seg.words:
                    mid = (w.start + w.end) / 2
                    for s in slots:
                        if s[0] <= mid < s[1]:
                            s[2] += w.word
            heard += [s[2].strip() for s in slots]
        return heard

    for name in names:
        out = Path(work) / name
        out.mkdir(parents=True, exist_ok=True)
        todo = {f'{key}.{i}': text for key, texts in LINES[VOICES[name][0]].items() for i, text in enumerate(texts) if not (out / f'{key}.{i}.wav').exists()}
        best = {}
        for _ in range(TRIES):
            left = [k for k in todo if best.get(k, (0,))[0] < 0.97]
            clips = [speak(name, todo[k]) for k in left]
            for k, clip, heard in zip(left, clips, listen(clips)):
                score = difflib.SequenceMatcher(None, plain(todo[k]), plain(heard)).ratio()
                if score > best.get(k, (-1,))[0]:
                    best[k] = (score, clip, heard)
        for k, (score, (x, rate), heard) in best.items():
            sf.write(out / f'{k}.wav', x, rate)
            print(f'{score:.2f} {name} {k} "{todo[k]}" -> "{heard}" {len(x) / rate:.2f}s', flush=True)


def treat(x, rate, radio):
    """the announcer comes through a radio, the soldiers stand there: band and saturation, then the same loudness for all"""
    from scipy.signal import butter, resample_poly, sosfilt
    x = resample_poly(x, 80, 147) if rate == 44100 else x
    x = sosfilt(butter(2, [320, 4800] if radio else [160, 9500], 'band', fs=RATE, output='sos'), x)
    x = x + (0.6 if radio else 0.3) * sosfilt(butter(1, [1800, 4200], 'band', fs=RATE, output='sos'), x)  # presence, over the gunfire
    n = RATE // 50
    env = np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same')) + 1e-4
    x = x * (env / env.max()) ** (-0.35) * (env > 0.004 * env.max())  # compression
    x = x / np.sqrt(np.mean(x * x)) * 0.2
    x = np.tanh((2.6 if radio else 2.2) * x)
    return x / np.abs(x).max() * 0.89


def pack(work, names):
    dest = ROOT / 'public/assets/audio/voices'
    dest.mkdir(parents=True, exist_ok=True)
    table = ROOT / 'src/audio/voiceSprites.json'
    sprites = json.loads(table.read_text()) if table.exists() else {}  # the voices not asked for stay as they are
    lead, tail = 0.03, 0.08  # s kept around each line: the MP3 decoders of the browsers do not all start at the same sample
    for name in names:
        kind = VOICES[name][0]
        track, at, clips = [np.zeros(int(0.2 * RATE))], 0.2, {}
        for key, texts in LINES[kind].items():
            for i in range(len(texts)):
                x, rate = sf.read(Path(work) / name / f'{key}.{i}.wav')
                x = treat(x, rate, kind.startswith('announcer'))
                clips.setdefault(key, []).append([round(at - lead, 3), round(len(x) / RATE + lead + tail, 3)])
                gap = np.zeros(int(0.2 * RATE))
                track += [x, gap]; at += (len(x) + len(gap)) / RATE
        pcm = (np.concatenate(track) * 32767).astype('<i2').tobytes()
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '56k' if kind.startswith('announcer') else '48k',
                        '-map_metadata', '-1', str(dest / f'{name}.mp3')], input=pcm, check=True)
        sprites[name] = clips
        print(name, f'{at:.0f}s', (dest / f'{name}.mp3').stat().st_size // 1024, 'KB')
    table.write_text('{\n' + ',\n'.join(f'  "{n}": ' + json.dumps(c, separators=(',', ':')) for n, c in sprites.items()) + '\n}\n')


if __name__ == '__main__':
    if len(sys.argv) > 4 and sys.argv[1] == 'say':
        say(*sys.argv[2:5], sys.argv[5:] or list(VOICES))
    elif len(sys.argv) > 2 and sys.argv[1] == 'pack':
        pack(sys.argv[2], sys.argv[3:] or list(VOICES))
    else:
        sys.exit(__doc__)
