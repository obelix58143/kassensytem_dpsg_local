#!/usr/bin/env python3
"""Erzeugt die Sprachaufnahmen für die Nummern-Ansage am Kundendisplay.

Einmalig auf einem Entwickler-Rechner ausführen; das Ergebnis (frontend/public/ansage/)
wird mit ins Frontend gebaut und läuft danach komplett offline.

Benötigt:  pip install piper-tts lameenc
           eine deutsche Piper-Stimme, z. B. de_DE-thorsten-high (CC0):
           python -m piper.download_voices de_DE-thorsten-high

    python tools/ansage_erzeugen.py --stimme de_DE-thorsten-high.onnx

Aufnahmen: nummer, abholen, z1..z99, h1..h9 (hundert), t1..t9 (tausend) –
das Display setzt daraus jede Nummer bis 9999 zusammen (siehe frontend/src/ansage.js).
"""
import argparse
import array
import json
import os
import wave
import io

EINER = ["", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun"]
ZEHNER = ["", "zehn", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"]
TEEN = {11: "elf", 12: "zwölf", 13: "dreizehn", 14: "vierzehn", 15: "fünfzehn", 16: "sechzehn",
        17: "siebzehn", 18: "achtzehn", 19: "neunzehn"}


def zahlwort(n):
    """1..99 als deutsches Wort (zum Vorlesen)"""
    if n in TEEN:
        return TEEN[n]
    e, z = n % 10, n // 10
    if z == 0:
        return EINER[e]
    if e == 0:
        return ZEHNER[z]
    return ("ein" if e == 1 else EINER[e]) + "und" + ZEHNER[z]


def texte():
    t = {"nummer": "Nummer", "abholen": "bitte abholen!"}
    for n in range(1, 100):
        t[f"z{n}"] = zahlwort(n)
    for n in range(1, 10):
        t[f"h{n}"] = ("ein" if n == 1 else EINER[n]) + "hundert"
        t[f"t{n}"] = ("ein" if n == 1 else EINER[n]) + "tausend"
    return t


def stille_kuerzen(samples, rate, schwelle=300, rand_ms=25):
    """Stille am Anfang/Ende entfernen, damit die Teile flüssig aneinanderpassen"""
    laut = [i for i, s in enumerate(samples) if abs(s) > schwelle]
    if not laut:
        return samples
    rand = int(rate * rand_ms / 1000)
    return samples[max(0, laut[0] - rand): laut[-1] + rand]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stimme", required=True, help="Pfad zur .onnx-Stimme")
    ap.add_argument("--ziel", default=os.path.join(os.path.dirname(__file__), "..", "frontend", "public", "ansage"))
    ap.add_argument("--tempo", type=float, default=1.0, help="<1 = schneller, >1 = langsamer")
    args = ap.parse_args()

    import lameenc
    from piper import PiperVoice, SynthesisConfig

    stimme = PiperVoice.load(args.stimme)
    cfg = SynthesisConfig(length_scale=args.tempo)
    os.makedirs(args.ziel, exist_ok=True)
    groesse = 0
    for name, text in texte().items():
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            stimme.synthesize_wav(text, w, syn_config=cfg)
        buf.seek(0)
        with wave.open(buf, "rb") as w:
            rate = w.getframerate()
            samples = array.array("h", w.readframes(w.getnframes()))
        samples = stille_kuerzen(samples, rate)
        enc = lameenc.Encoder()
        enc.set_bit_rate(48)
        enc.set_in_sample_rate(rate)
        enc.set_channels(1)
        enc.set_quality(2)
        mp3 = enc.encode(samples.tobytes()) + enc.flush()
        with open(os.path.join(args.ziel, f"{name}.mp3"), "wb") as f:
            f.write(mp3)
        groesse += len(mp3)
    with open(os.path.join(args.ziel, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"stimme": os.path.basename(args.stimme), "bis": 9999}, f)
    print(f"{len(texte())} Aufnahmen, {groesse // 1024} kB → {os.path.abspath(args.ziel)}")


if __name__ == "__main__":
    main()
