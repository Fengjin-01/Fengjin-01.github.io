"""Regenerate the optimized image derivatives from the original artwork.

Run from anywhere (Python 3.12 + Pillow 12.3 with built-in AVIF support):

    python tools/optimize-images.py

Source files (never modified):
    images/bg.jpg       - actually a PNG; 1229x691 full-bleed background
    images/xingye.png   - 394x478 splash illustration

Outputs:
    images/bg-{640,960,1229}.{avif,webp}
    images/bg-1229.jpg  - fallback for browsers without WebP/AVIF
    images/xingye-394.png - 256-colour palette PNG (visually lossless pixel art)
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, features

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "images"

BG_WIDTHS = (640, 960, 1229)
BG_AVIF_QUALITY = 65
BG_WEBP_QUALITY = 80
BG_JPEG_QUALITY = 80
ART_COLORS = 256


def kb(path: Path) -> str:
    return f"{path.stat().st_size / 1024:.1f} KB"


def main() -> None:
    if not features.check("avif") or not features.check("webp"):
        raise SystemExit("Pillow lacks AVIF/WebP support; use Pillow >= 11.3 with libavif.")

    art = Image.open(IMAGES / "xingye.png")
    art.load()
    if art.mode != "RGBA":
        art = art.convert("RGBA")
    # Snap fully transparent pixels to the same colour so the palette stays small.
    r, g, b, a = art.split()
    r = Image.composite(r, Image.new("L", art.size, 0), a.point(lambda v: 255 if v else 0))
    g = Image.composite(g, Image.new("L", art.size, 0), a.point(lambda v: 255 if v else 0))
    b = Image.composite(b, Image.new("L", art.size, 0), a.point(lambda v: 255 if v else 0))
    art = Image.merge("RGBA", (r, g, b, a))
    palette = art.quantize(colors=ART_COLORS, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    out = IMAGES / "xingye-394.png"
    palette.save(out, "PNG", optimize=True)
    print(f"{out.name:22s} {kb(out):>9s}")

    bg = Image.open(IMAGES / "bg.jpg").convert("RGB")
    for width in BG_WIDTHS:
        height = round(bg.height * width / bg.width)
        frame = bg if width == bg.width else bg.resize((width, height), Image.Resampling.LANCZOS)
        for ext, fmt, options in (
            ("avif", "AVIF", dict(quality=BG_AVIF_QUALITY, speed=6)),
            ("webp", "WEBP", dict(quality=BG_WEBP_QUALITY, method=6)),
        ):
            out = IMAGES / f"bg-{width}.{ext}"
            frame.save(out, fmt, **options)
            print(f"{out.name:22s} {kb(out):>9s}")
        if width == bg.width:
            out = IMAGES / f"bg-{width}.jpg"
            frame.save(out, "JPEG", quality=BG_JPEG_QUALITY, optimize=True, progressive=True)
            print(f"{out.name:22s} {kb(out):>9s}")


if __name__ == "__main__":
    main()
