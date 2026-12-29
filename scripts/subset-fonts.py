#!/usr/bin/env python3
"""Build the self-hosted OhWhatIf display fonts (zero third-party requests).

Display face = one CSS family ("OhWhatIf Display") split into two files:
  * fonts/ohwhatif-display-tc.woff2  <- Chiron GoRound TC (OFL 1.1), CJK only
  * fonts/ohwhatif-display-en.woff2  <- Bricolage Grotesque (OFL 1.1), Latin only

Only the glyphs actually used by display headings are kept, so the CJK file
stays tiny. Re-run this script whenever a display string in main.js changes:

  pip install fonttools brotli
  python3 scripts/subset-fonts.py \
      --chiron /path/to/ChironGoRoundTC[wght].ttf \
      --bricolage /path/to/BricolageGrotesque[opsz,wdth,wght].ttf

The script fails loudly if any display character is missing from the output.
"""
import argparse
import json
import pathlib
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "fonts"

# COPY keys (main.js, both languages) rendered in the display face.
DISPLAY_KEYS = [
    "heroLine1", "heroPunct1", "heroLine2", "heroPunct2",
    "liveSectionLabel", "upcomingSectionLabel",
    "auroraTitle", "musicTitle", "lifeTitle", "psychTitle", "gameTitle",
]
# Extra strings (og-image card, wordmark fallback text).
EXTRA = "OhWhatIf ohwhatif.com"

LATIN_BASE = "".join(chr(c) for c in range(0x20, 0x7F)) + "øíéåäö’‘“”–—·…"


def is_cjk(ch: str) -> bool:
    cp = ord(ch)
    return (
        0x2E80 <= cp <= 0x9FFF  # CJK radicals, punctuation, kana, ideographs
        or 0xF900 <= cp <= 0xFAFF
        or 0xFF00 <= cp <= 0xFFEF  # full-width forms (，！？)
        or cp in (0x22EF,)  # ⋯ midline ellipsis
    )


def collect_display_text() -> str:
    src = (ROOT / "main.js").read_text(encoding="utf-8")
    text = []
    for key in DISPLAY_KEYS:
        found = re.findall(r'\b%s:\s*"((?:[^"\\]|\\.)*)"' % re.escape(key), src)
        if len(found) < 2:
            sys.exit(f"COPY key {key!r} not found in both languages (got {len(found)})")
        text.extend(json.loads('"%s"' % s) for s in found)
    text.append(EXTRA)
    return "".join(text)


def build(src: pathlib.Path, axes: dict, chars: str, out: pathlib.Path, features: str) -> TTFont:
    font = TTFont(str(src))
    opts = subset.Options()
    opts.layout_features = features.split(",")
    opts.hinting = False
    opts.desubroutinize = True
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]  # keep copyright + OFL license
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(text=chars)
    sub.subset(font)
    font = instancer.instantiateVariableFont(font, axes, updateFontNames=False)
    font.flavor = "woff2"
    out.parent.mkdir(parents=True, exist_ok=True)
    font.save(str(out))
    return TTFont(str(out))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--chiron", required=True, type=pathlib.Path)
    ap.add_argument("--bricolage", required=True, type=pathlib.Path)
    args = ap.parse_args()

    display = collect_display_text()
    cjk = sorted({c for c in display if is_cjk(c)})
    latin_needed = {c for c in display if not is_cjk(c) and not c.isspace()}
    latin = sorted(set(LATIN_BASE) | latin_needed)

    tc_out = OUT_DIR / "ohwhatif-display-tc.woff2"
    en_out = OUT_DIR / "ohwhatif-display-en.woff2"
    tc = build(args.chiron, {"wght": (400, 700)}, "".join(cjk), tc_out,
               "kern,liga,palt,vpal,locl")
    en = build(args.bricolage, {"opsz": 48, "wdth": 100, "wght": (400, 700)},
               "".join(latin), en_out, "kern,liga,calt,ss01")

    missing = [c for c in cjk if ord(c) not in tc.getBestCmap()]
    missing += [c for c in latin_needed if ord(c) not in en.getBestCmap()]
    if missing:
        sys.exit("Missing display glyphs: " + "".join(missing))

    print(f"CJK glyphs ({len(cjk)}): {''.join(cjk)}")
    for p in (tc_out, en_out):
        print(f"{p.relative_to(ROOT)}  {p.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
