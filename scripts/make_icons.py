#!/usr/bin/env python3
"""Generate the Responsive Lens PNG icons. Requires Pillow."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ICON_DIR = ROOT / "extension" / "assets" / "icons"
DOCS_DIR = ROOT / "docs"
SCALE = 4
SIZE = 1024


def rounded(draw, box, radius, fill):
    draw.rounded_rectangle(box, radius=radius, fill=fill)


def make_icon():
    image = Image.new("RGBA", (SIZE * SCALE, SIZE * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    s = SCALE

    rounded(draw, (0, 0, SIZE * s - 1, SIZE * s - 1), 224 * s, "#101215")
    rounded(draw, (10 * s, 10 * s, (SIZE - 10) * s, (SIZE - 10) * s), 216 * s, "#14171b")
    draw.rounded_rectangle(
        (20 * s, 20 * s, (SIZE - 20) * s, (SIZE - 20) * s),
        radius=208 * s,
        outline="#2c3320",
        width=6 * s,
    )

    bars = [
        (225, 500, 150, "#95b849"),
        (437, 350, 150, "#c8f65a"),
        (649, 440, 150, "#adcf52"),
    ]
    for x, top, width, color in bars:
        rounded(
            draw,
            (x * s, top * s, (x + width) * s, 780 * s),
            42 * s,
            color,
        )

    return image.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


def main():
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    DOCS_DIR.mkdir(parents=True, exist_ok=True)

    icon = make_icon()
    for size in (16, 32, 48, 128):
        icon.resize((size, size), Image.Resampling.LANCZOS).save(ICON_DIR / f"icon{size}.png")
    icon.resize((512, 512), Image.Resampling.LANCZOS).save(DOCS_DIR / "icon-512.png")
    print("Wrote icons to", ICON_DIR)


if __name__ == "__main__":
    main()
