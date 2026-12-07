"""Turn the design assets (design-assets/, not committed) into game sprites (app/public/assets/sprites/).

Run from the repository root:  python3 -I app/scripts/prepare-sprites.py
Needs Pillow. Outputs are committed so the game build never needs Python.
- near-transparent noise (alpha < 40) becomes fully transparent
- frames / projectiles are trimmed and sized for the 480x800 game at 1x
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'design-assets'
OUT = ROOT / 'app' / 'public' / 'assets' / 'sprites'
ALPHA_MIN = 40


def clean(im):
    im = im.convert('RGBA')
    a = im.getchannel('A').point(lambda v: 0 if v < ALPHA_MIN else v)
    im.putalpha(a)
    return im


def trim(im):
    return im.crop(im.getbbox())


def fit(im, w, h):
    s = min(w / im.width, h / im.height)
    r = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    c = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    c.alpha_composite(r, ((w - r.width) // 2, (h - r.height) // 2))
    return c


def cell(sheet, i, margin=6):
    cw, ch = sheet.width / 4, sheet.height / 2
    col, row = i % 4, i // 4
    return sheet.crop((round(col * cw) + margin, round(row * ch) + margin, round((col + 1) * cw) - margin, round((row + 1) * ch) - margin))


def middle_column(im, columns=5):
    im = trim(im)
    w = im.width / columns
    return trim(im.crop((round(2 * w), 0, round(3 * w), im.height)))


def finalize(im):
    # resizing can bring back faint edge pixels: clean once more so no alpha 1..39 remains
    return clean(im)


def save(name, im):
    im = finalize(im)
    im.save(OUT / name)
    hist = im.getchannel('A').histogram()
    print(f'{name:28s} {im.size}  alpha1-39={sum(hist[1:ALPHA_MIN])}')


def main():
    OUT.mkdir(parents=True, exist_ok=True)

    # dragon: 4 wing frames cropped by the union bbox so the body never shifts between frames
    # sliced from the 4-frame strip (543px each): the separate wing-up file was saved split in half
    strip = Image.open(SRC / 'dragon-flight-wing-frames.png')
    fw = strip.width // 4
    frames = [clean(strip.crop((i * fw, 0, (i + 1) * fw, strip.height))) for i in range(4)]  # up, mid, down, return
    boxes = [f.getbbox() for f in frames]
    union = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    h = 56
    for i, f in enumerate(frames):
        c = f.crop(union)
        w = round(c.width * h / c.height)
        save(f'player-dragon-{i}.png', c.resize((w, h), Image.LANCZOS))

    early = clean(Image.open(SRC / 'dragon-attack-early-evolution-sheet.png'))
    save('breath-early-1.png', fit(trim(cell(early, 0)), 8, 24))
    save('breath-early-6.png', fit(middle_column(cell(early, 5)), 10, 26))
    save('breath-early-7.png', fit(middle_column(cell(early, 6)), 12, 28))
    save('breath-early-8.png', fit(middle_column(cell(early, 7)), 14, 30))

    evo = clean(Image.open(SRC / 'dragon-attack-evolution-sheet.png'))
    save('breath-evo-9.png', fit(trim(cell(evo, 0)), 16, 40))
    save('breath-evo-14.png', fit(middle_column(cell(evo, 5)), 17, 42))
    save('breath-evo-15.png', fit(middle_column(cell(evo, 6)), 18, 44))
    save('breath-evo-16.png', fit(middle_column(cell(evo, 7)), 20, 46))

    flame = trim(clean(Image.open(SRC / 'dragon-breath-projectile.png')))
    fh = 320
    save('ult-dragon-flame.png', flame.resize((round(flame.width * fh / flame.height), fh), Image.LANCZOS))


if __name__ == '__main__':
    main()
