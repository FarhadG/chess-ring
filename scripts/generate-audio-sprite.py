#!/usr/bin/env python3
"""Generate a calm, natural-sounding offline chess notation audio sprite using Edge Neural TTS + ffmpeg."""
import asyncio
import json
import os
import subprocess
import tempfile
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "audio"
OUT_DIR.mkdir(parents=True, exist_ok=True)

VOICE = "en-US-AndrewNeural"
RATE = "-18%"

FILES = ["a", "b", "c", "d", "e", "f", "g", "h"]
RANKS = ["1", "2", "3", "4", "5", "6", "7", "8"]

CLIPS: dict[str, str] = {}

# 64 squares: hyphenated "A-1".."A-8" avoids schwa "uh", while "B1".."H8" read cleanly in one breath
for f in FILES:
    for r in RANKS:
        if f == "a":
            CLIPS[f"{f}{r}"] = f"A-{r}."
        else:
            CLIPS[f"{f}{r}"] = f"{f.upper()}{r}."

# Disambiguation files & ranks + natural pawn-capture phrases ("E takes", "A takes")
for f in FILES:
    CLIPS[f"file_{f}"] = f"from {f.upper()}-file" if f == "a" else f"from {f.upper()}"
    CLIPS[f"file_{f}_takes"] = f"{f.upper()}-takes"
for r in RANKS:
    CLIPS[f"rank_{r}"] = f"from rank {r}"

# Natural whole-phrase piece actions so speech flows like a human coach
PIECES = [
    ("king", "King"),
    ("queen", "Queen"),
    ("rook", "Rook"),
    ("bishop", "Bishop"),
    ("knight", "Knight"),
    ("pawn", "Pawn"),
]

for key, label in PIECES:
    CLIPS[key] = f"{label}."
    CLIPS[f"{key}_to"] = f"{label} to"
    CLIPS[f"{key}_takes"] = f"{label} takes"

CLIPS.update(
    {
        "takes": "takes",
        "to": "to",
        "on": "on",
        "from": "from",
        "and": "and",
        "starts_on": "starts on",
        "moves_to": "moves to",
        "then": "then",
        "dir_up": "up",
        "dir_down": "down",
        "dir_left": "left",
        "dir_right": "right",
        "dir_up_right": "up right",
        "dir_up_left": "up left",
        "dir_down_right": "down right",
        "dir_down_left": "down left",
        "num_1": "one",
        "num_2": "two",
        "num_3": "three",
        "num_4": "four",
        "num_5": "five",
        "squares": "squares",
        "square": "square",
        "check": "check.",
        "checkmate": "checkmate.",
        "castles_kingside": "Castles kingside.",
        "castles_queenside": "Castles queenside.",
        "promotes_to": "promotes to",
        "promotes_to_queen": "promotes to Queen.",
        "promotes_to_rook": "promotes to Rook.",
        "promotes_to_bishop": "promotes to Bishop.",
        "promotes_to_knight": "promotes to Knight.",
        "white": "White.",
        "black": "Black.",
        "light": "Light.",
        "dark": "Dark.",
        "correct": "Correct.",
        "wrong": "Missed.",
        "illegal": "Illegal move.",
        "your_turn": "Your turn.",
    }
)


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


async def synth_clip(
    sem: asyncio.Semaphore, key: str, text: str, tmp_path: Path
) -> tuple[str, Path]:
    raw_mp3 = tmp_path / f"{key}_raw.mp3"
    async with sem:
        for attempt in range(3):
            try:
                comm = edge_tts.Communicate(text, VOICE, rate=RATE)
                await comm.save(str(raw_mp3))
                return key, raw_mp3
            except Exception:
                if attempt == 2:
                    raise
                await asyncio.sleep(0.8 * (attempt + 1))
    return key, raw_mp3


async def main() -> None:
    pad_sec = 0.08  # generous clean spacer inside sprite

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        sem = asyncio.Semaphore(6)

        tasks = [synth_clip(sem, k, txt, tmp_path) for k, txt in CLIPS.items()]
        synthed = await asyncio.gather(*tasks)
        raw_by_key = dict(synthed)

        spacer = tmp_path / "spacer.wav"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "anullsrc=r=24000:cl=mono",
                "-t",
                str(pad_sec),
                str(spacer),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        wav_files: list[tuple[str, Path, float]] = []
        for key in CLIPS:
            raw_mp3 = raw_by_key[key]
            wav = tmp_path / f"{key}.wav"
            # Gentle silence trim (-52dB) preserving natural consonant tails + 55ms soft padding
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-i",
                    str(raw_mp3),
                    "-ar",
                    "24000",
                    "-ac",
                    "1",
                    "-af",
                    "silenceremove=start_periods=1:start_threshold=-52dB:detection=peak,areverse,silenceremove=start_periods=1:start_threshold=-52dB:detection=peak,areverse,apad=pad_dur=0.055",
                    str(wav),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            dur = probe_duration(wav)
            wav_files.append((key, wav, dur))

        concat_txt = tmp_path / "concat.txt"
        sprite_map: dict[str, list[float]] = {}
        cursor = 0.0
        lines: list[str] = []
        for key, wav, dur in wav_files:
            sprite_map[key] = [round(cursor, 4), round(dur, 4)]
            lines.append(f"file '{wav}'")
            lines.append(f"file '{spacer}'")
            cursor += dur + pad_sec

        concat_txt.write_text("\n".join(lines), encoding="utf-8")

        out_mp3 = OUT_DIR / "notation-sprite.mp3"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                str(concat_txt),
                "-c:a",
                "libmp3lame",
                "-b:a",
                "56k",
                "-ar",
                "24000",
                "-ac",
                "1",
                str(out_mp3),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        out_json = OUT_DIR / "notation-sprite.json"
        out_json.write_text(
            json.dumps({"voice": VOICE, "rate": RATE, "clips": sprite_map}, indent=2),
            encoding="utf-8",
        )
        size_kb = os.path.getsize(out_mp3) / 1024
        print(f"Generated {len(sprite_map)} natural clips ({VOICE}, {RATE}) -> {out_mp3} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    asyncio.run(main())
