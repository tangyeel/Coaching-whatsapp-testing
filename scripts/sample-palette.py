"""Sample the hero photograph for the three system colours.

Deep: median of the darkest 10 percent of pixels.
Light: median of the brightest 3 percent of pixels.
Accent: median of saturated green pixels with enough luminance.

Run from the repo root:
    python scripts/sample-palette.py
"""

from pathlib import Path

import numpy as np
from PIL import Image

PHOTO = Path(__file__).resolve().parents[1] / "public" / "hero" / "classroom-hero.jpg"


def hex_colour(rgb):
    return "#%02X%02X%02X" % tuple(int(round(float(v))) for v in rgb)


def main():
    image = np.asarray(Image.open(PHOTO).convert("RGB")).astype(float)
    r, g, b = image[..., 0], image[..., 1], image[..., 2]
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    mx = image.max(axis=2)
    mn = image.min(axis=2)
    sat = (mx - mn) / (mx + 1e-6)

    dark = image[lum <= np.percentile(lum, 10)]
    light = image[lum >= np.percentile(lum, 97)]
    accent_mask = (g > r * 1.15) & (g > b * 1.05) & (sat > 0.55) & (lum > 80)
    accent = image[accent_mask]

    print(f"photo: {PHOTO.name} ({image.shape[1]}x{image.shape[0]})")
    print(f"deep:   {hex_colour(np.median(dark, axis=0))}")
    print(f"light:  {hex_colour(np.median(light, axis=0))}")
    print(f"accent: {hex_colour(np.median(accent, axis=0))}")


if __name__ == "__main__":
    main()
