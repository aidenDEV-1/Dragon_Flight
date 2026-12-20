"""Turn the design assets (design-assets/, not committed) into game sprites (app/public/assets/sprites/).

Run from the repository root:  python3 -I app/scripts/prepare-sprites.py
Needs Pillow and numpy. Outputs are committed so the game build never needs Python (except the boss dragon).
- near-transparent noise (alpha < 40) becomes fully transparent
- frames / projectiles are trimmed and sized in 1x units, saved at DENSITY (2x) pixels
- the dragon frames get a small brightness/contrast/saturation lift (DRAGON_BOOST) to read on the dark background (every skin and stage)
- enemy UFOs are cut from design-assets/ufo-ref/ufo-reference*.png (navy background keyed out), each dome aligned to the game's face window
- screen backgrounds (title / shop / hall of fame) are fitted to the 720x768 screen as JPEG in app/public/assets/screens/
- the boss dragon is cut from design-assets/dragon-boss-*.png into app/src/assets/boss/ (gitignored: it has the user's photo), its red body recoloured black
- dragon skins (jade / ice / ember / pearl / obsidian) are copied from design-assets/dragon-variants/ into app/public/assets/skins/<skin>/ (same names and sizes as the violet sprites) with a hue-turned leaf
- the waxball boss (2026-12-20): 5 HP stages cut from design-assets/waxball-boss-full-face-evolution-sheet.png into app/src/assets/boss/waxball-1..5.png (gitignored: a real face), its 3 skill sprites into app/public/assets/sprites/wax-*.png
- the shop (2026-12-18): the reference background / egg / shield / orb from reference/sky_adventure_shop_source/, 512px dragon portraits for 3 stages and the stage 2-3 flight frames per skin
"""
import base64
import io
import re
from pathlib import Path
import shutil
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageStat

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'design-assets'
OUT = ROOT / 'app' / 'public' / 'assets' / 'sprites'
ALPHA_MIN = 40
# the dragon is dark purple on a dark navy background: lift it a little (brightness -> contrast -> saturation)
DRAGON_BOOST = {'brightness': 1.35, 'contrast': 1.15, 'saturation': 1.15}
# textures are drawn at 2x pixels: the game renders the 720x768 world on a 2x canvas (app/src/logic/artScale.ts RENDER_SCALE)
DENSITY = 2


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



def leaf_from_odd_sheet(sheet):
    """Green leaf (the 'ellipse' shot) from the odd-evolution sheet, whose panels have an opaque navy background.

    Panel 2's two leaves are the same shape 186px apart, each partly hidden behind the capsule: the left leaf gives
    the part left of x=770, the right leaf the rest (including the curl at the bottom), so the whole asymmetric leaf
    with its curl survives. Alpha comes from brightness with a soft ramp so the green glow stays: navy -> 0, leaf -> 255.
    """
    x0, x1, y0, y1, cut, dx = 690, 895, 165, 545, 770, 186
    src = sheet.convert('RGBA')
    c = Image.new('RGBA', (x1 - x0, y1 - y0), (0, 0, 0, 0))
    c.paste(src.crop((x0, y0, cut, y1)), (0, 0))
    c.paste(src.crop((cut + dx, y0, x1 + dx, y1)), (cut - x0, 0))
    px = c.load()
    for y in range(c.height):
        for x in range(c.width):
            r, g, b, _ = px[x, y]
            m = (r + g + b) / 3
            px[x, y] = (r, g, b, 0 if m < 95 else min(255, int((m - 95) * 255 / 80)))
    return trim(c)


def boost(im, brightness, contrast, saturation):
    """Brighter / punchier colors; alpha is kept as is."""
    # enhance RGB only: Contrast uses the mean grey, and transparent (black) pixels would drag it down
    alpha = im.getchannel('A')
    rgb = im.convert('RGB')
    rgb = ImageEnhance.Brightness(rgb).enhance(brightness)
    rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
    rgb = ImageEnhance.Color(rgb).enhance(saturation)
    out = rgb.convert('RGBA')
    out.putalpha(alpha)
    return out


def mean_rgb(im):
    """Mean RGB over visible pixels (for the log line)."""
    mask = im.getchannel('A').point(lambda v: 255 if v > 0 else 0)
    return [round(v) for v in ImageStat.Stat(im.convert('RGB'), mask=mask).mean]


def cell(sheet, i, margin=6):
    cw, ch = sheet.width / 4, sheet.height / 2
    col, row = i % 4, i // 4
    return sheet.crop((round(col * cw) + margin, round(row * ch) + margin, round((col + 1) * cw) - margin, round((row + 1) * ch) - margin))


def middle_column(im, columns=5):
    im = trim(im)
    w = im.width / columns
    return trim(im.crop((round(2 * w), 0, round(3 * w), im.height)))


def shaped_column(sheet_cell, center_x, pitch, single):
    """One line of a multi-line sheet panel, without the straight cut at its sides.

    Crops `pitch` px around center_x (x in the trimmed cell), then multiplies its alpha by the single-flame
    silhouette (panel 1, 90% wide, soft edge) so the neighbours' glow fades round instead of ending in a line.
    """
    c = trim(sheet_cell)
    col = c.crop((round(center_x - pitch / 2), 0, round(center_x + pitch / 2), c.height))
    w, h = col.size
    m = single.getchannel('A').point(lambda v: 255 if v > 60 else 0)
    mw = round(w * 0.9)
    m = m.resize((mw, h), Image.LANCZOS)
    mask = Image.new('L', (w, h), 0)
    mask.paste(m, ((w - mw) // 2, 0))
    mask = mask.filter(ImageFilter.GaussianBlur(w * 0.06))
    col.putalpha(ImageChops.multiply(col.getchannel('A'), mask))
    return trim(col)


def stretch_to(im, w, h):
    """Exact w x h (breath lines are drawn wider than the sheet so they touch at the game's line spacing)."""
    return im.resize((w, h), Image.LANCZOS)


def capsule(path, center_x, pitch, y0, y1, margin=12):
    """One capsule of a dragon-breath-level image (capsules side by side, glow touching).

    Crops `pitch` px around center_x and rows y0-margin..y1+margin, then a soft stadium mask (94% wide) fades the
    neighbours' glow so the sides are round instead of cut straight.
    """
    im = Image.open(path).convert('RGBA')
    c = im.crop((round(center_x - pitch / 2), y0 - margin, round(center_x + pitch / 2), y1 + margin))
    w, h = c.size
    mw = round(w * 0.94)
    x0 = (w - mw) // 2
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((x0, 0, x0 + mw - 1, h - 1), radius=mw // 2, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(w * 0.05))
    c.putalpha(ImageChops.multiply(c.getchannel('A'), mask))
    return clean(c)


def violet_wing(spiral_path, breath_path, height):
    """Left wing of the Lv25+ combined breath (mockup combo-A4): the left half of the opposed spiral art, recolored to
    the dragon breath so the two read as one piece.

    Hue = median hue of the dragon-breath-level-08 capsules (alpha > 120, ~201/255), saturation x0.95, value x1.35.
    """
    sp = Image.open(spiral_path).convert('RGBA')
    half = sp.crop((0, 0, sp.width // 2, sp.height))
    wing = half.crop(half.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox())
    br = Image.open(breath_path).convert('RGBA')
    mask = br.getchannel('A').point(lambda a: 255 if a > 120 else 0)
    hue = round(ImageStat.Stat(br.convert('RGB').convert('HSV').getchannel('H'), mask).median[0])
    _, s, v = wing.convert('RGB').convert('HSV').split()
    h = Image.new('L', wing.size, hue)
    s = s.point(lambda x: min(255, round(x * 0.95)))
    v = v.point(lambda x: min(255, round(x * 1.35)))
    out = Image.merge('HSV', (h, s, v)).convert('RGB').convert('RGBA')
    out.putalpha(wing.getchannel('A'))
    return out.resize((round(out.width * height / out.height), height), Image.LANCZOS)


def finalize(im):
    # resizing can bring back faint edge pixels: clean once more so no alpha 1..39 remains
    return clean(im)


def save(name, im):
    im = finalize(im)
    im.save(OUT / name)
    hist = im.getchannel('A').histogram()
    print(f'{name:28s} {im.size}  alpha1-39={sum(hist[1:ALPHA_MIN])}')


# enemy UFOs: cut from two illustrations. Each crop is the game's 100x100 design square (app/src/logic/ufoArt.ts):
# the dome's inner glass (outer radius x UFO_GLASS) maps onto the kind's face window, so photos fit the dome later.
UFO_SOURCES = {  # name: (file, background colour, first label row)
    'A': (SRC / 'ufo-ref' / 'ufo-reference.png', (10, 16, 47), 615),
    'B': (SRC / 'ufo-ref' / 'ufo-reference-2.png', (4, 10, 44), 605),
}
UFO_KEY = (14, 60)  # colour distance from the background: <= 14 transparent, >= 60 opaque, soft in between
UFO_GLASS = 160 / 176  # inner glass radius / outer dome radius
# sprite: (source, dome centre px, dome outer radius px, face window (cx, cy, r) in design units = ufoArt.ts UFO_FACE)
UFO_SHIPS = {
    'normal': ('A', (381, 290), 176, (50, 42, 26)),
    'charger': ('A', (1086, 290), 176, (50, 42, 26)),
    'sniper': ('A', (1787, 290), 176, (50, 42, 26)),
    'drone': ('B', (395.5, 318), 114.5, (50, 44, 26)),
    'defender': ('B', (1057.5, 270), 170.5, (51, 45, 24)),  # with the shield bubble
    'defender-broken': ('B', (1736.5, 270), 173.5, (51, 45, 24)),  # same face window: no jump when the shield breaks
}
UFO_SIZE = {'normal': 36, 'charger': 36, 'sniper': 36, 'drone': 26, 'defender': 42, 'defender-broken': 42}  # 1x units (= UFO_SIZE)

# Boss: the user's dragon illustration (has the user's own photo: output is gitignored, see app/src/assets/boss/README.md)
BOSS_SRC = 'dragon-boss-face-direct-photo-centered-elongated.png'  # 1086x1448, transparent
BOSS_OUT = ROOT / 'app' / 'src' / 'assets' / 'boss' / 'boss-dragon.png'
BOSS_CUT = 400  # source rows above this (the long tail) are dropped; wings start here
BOSS_NECK = (530, 1277, 563, 1290)  # (x0, y0, x1, y1) source box: the dragon's neck tip under the chin, made transparent
BOSS_TEX = (480, 448)  # texture px (2x): app/src/logic/bossArt.ts BOSS_ART.textureWidth/Height
# Black dragon (2026-12-10-black-boss): red scales + purple shading -> near-black; orange membranes, gems,
# gold horns/claws and the face photo keep their colour (concept design-assets/boss-black-concept.png, option A)
BOSS_BLACK = {
    'hue': (315, 12),      # degrees, wraps through 0: the red/purple range that is recoloured
    'sat': (0.2, 0.4),     # saturation ramp: 0 below 0.2 (greys, hair), full above 0.4
    'gain': 0.55,          # new grey = luminance x this (keeps the shading)
    'blue': 1.08,          # slight cold tint on the blue channel
    'lift': 0.027,         # added to every channel so the darkest lines are not pure black
}
BOSS_FACE_KEEP = (548, 1150, 72, 100, 0.15)  # source ellipse (cx, cy, rx, ry, feather): the face photo is never recoloured (lips are red)
# Boss face blood (T08): blood marks lifted from the Codex preview (4 panels = 75/50/25/0% hp) and moved onto
# the source face with a 3-point affine (left eye, right eye, mouth). Output has the user's face layout: gitignored.
DMG_PREVIEW = 'boss-hp-persistent-face-damage-preview.png'  # 1754x897 RGB
DMG_PANEL_DX = (0, 422, 845, 1271)  # x offset of each panel's face from panel 1 (eye-band template match, dy = 0)
DMG_PREVIEW_PTS = ((216.7, 567.3), (276.0, 567.3), (246.7, 631.7))  # panel 1: left eye, right eye, mouth centre
DMG_SOURCE_PTS = ((506, 1124), (590, 1124), (548, 1204))  # the same points in BOSS_SRC (1086x1448)
DMG_FACE = (246.7, 610, 66, 100, 0.18)  # panel 1 ellipse (cx, cy, rx, ry, feather): blood taken inside, edge fades out
DMG_LIPS = (246.7, 632, 26, 11)  # panel 1 ellipse left out: the lips are red too
DMG_GAIN = 2.0  # alpha boost: the user wants it pouring, not faint
DMG_DRIP = 1.6  # drip length factor: (18..58 px) x (panel+1)/4 x this, in source px
DMG_DRIP_X = (470, 630)  # source columns of the face where drips run
DMG_BROW_Y = 1110  # source row: drips start only from streak ends below the brows
# armour cracks on the 25% (first <= 3) and 0% (all, longer) overlays: (x, y, first overlay number) in source px
DMG_CRACKS = ((200, 620, 3), (880, 620, 3), (900, 1180, 3), (180, 1180, 4), (330, 760, 4), (750, 760, 4), (540, 560, 4))
DMG_FACE_HOLE = (545, 1160, 125)  # source circle with no cracks (the face)
BOSS_BLOOD_OUT = ROOT / 'app' / 'src' / 'assets' / 'boss'  # boss-dragon-blood-{1..4}.png
# Waxball boss (2026-12-20-waxball-boss D02): the sheet has 5 balls (100/75/50/25/0% HP) on an opaque navy background
WAX_SHEET = 'waxball-boss-full-face-evolution-sheet.png'  # 2004x785 RGBA, alpha all 255
WAX_RUNS = ((6, 398), (400, 788), (791, 1181), (1185, 1579), (1583, 1995))  # x ranges of the 5 balls (measured)
WAX_ROWS = (150, 700)  # y range holding every ball (the HP labels are above 100)
WAX_TEX = 424  # square texture px (2x); app/src/logic/waxball.ts WAXBALL.textureSize
WAX_OUT = ROOT / 'app' / 'src' / 'assets' / 'boss'  # waxball-{1..5}.png (gitignored)
WAX_SKILLS = (  # (source in design-assets/waxball-boss-skills/, output in OUT, box in 1x units)
    ('shell-shard.png', 'wax-shard.png', (34, 38)),
    ('split-capsule.png', 'wax-capsule.png', (44, 58)),
)
WAX_WAVE = ('press-wave.png', 'wax-wave.png', (300, 66))  # stretched to the box: the game sizes each wave piece itself

# Screen backgrounds (codex art without text): the game draws the text on top. JPEG, committed.
SCREENS_OUT = ROOT / 'app' / 'public' / 'assets' / 'screens'
SCREEN_PX = (720 * DENSITY, 768 * DENSITY)  # the 720x768 world at 2x
SCREENS = {  # output name: (source, mode[, source whose top replaces this one's])
    'title.jpg': ('dragon-main-menu-hof-background.png', 'cover'),
    'hof-rank.jpg': ('dragon-hall-of-fame-ranking-background.png', 'tall'),
    # the records sheet has no title frame: its top (title frame, banners, dragon bar) comes from the ranking sheet
    'hof-records.jpg': ('dragon-hall-of-fame-background.png', 'tall', 'dragon-hall-of-fame-ranking-background.png'),
}
HOF_TOP_SEAM_Y = 446  # source px: night sky between the dragon bar and the first row frame on both sheets

# Dragon skins (2026-12-16-dragon-skins): finished game-size variants, copied as they are into app/public/assets/skins/<skin>/
SKINS_SRC = SRC / 'dragon-variants'
SKINS_OUT = ROOT / 'app' / 'public' / 'assets' / 'skins'
SKIN_IDS = ('jade', 'ice', 'ember', 'pearl', 'obsidian')
SKIN_FILES = {  # sub folder in dragon-variants/<skin>/ -> file names (same names as app/public/assets/sprites/)
    'flight': [f'player-dragon-{i}.png' for i in range(4)],
    'attacks': ['breath-early-1.png', 'breath-early-6.png', 'breath-early-7.png', 'breath-early-8.png',
                'breath-evo-3.png', 'breath-evo-4.png', 'breath-evo-5.png', 'breath-evo-14.png', 'breath-evo-15.png', 'breath-evo-16.png',
                'breath-dragon-17.png', 'breath-dragon-18.png', 'breath-dragon-19.png', 'breath-dragon-20.png', 'breath-dragon-21.png',
                'breath-wing-l.png', 'breath-wing-r.png'],
    'ultimate': ['ult-dragon-flame.png'],
}
# the green Lv4-8 leaf has no variant: rotated to the hue of the skin's breath-dragon-17 (measured; violet leaf is 140 deg)
SKIN_LEAF_HUE = {'jade': 125, 'ice': 191, 'ember': 8, 'pearl': 41, 'obsidian': 160}
SKIN_LEAF_FROM = 140

# Shop (2026-12-18-dragon-shop): reference art (not committed) -> app/public/assets/screens/shop.jpg and app/public/assets/shop/
REF = ROOT / 'reference' / 'sky_adventure_shop_source'
SHOP_OUT = ROOT / 'app' / 'public' / 'assets' / 'shop'
SHOP_BG_CROP_X = 150  # canvas px cut from the left of the 2304x1536 scaled background: the magic platform lands at world (220, 485)
SHOP_ICON_PX = 240  # shield / orb fitted into this square (shown at most 120 world px)
SHOP_REF_ALTS = {'shield.png': '은색 방패', 'ult.png': '푸른 마법 보호막'}  # images that only exist inside the html (data URI)
PORTRAIT_SKINS = ('violet',) + SKIN_IDS
PORTRAIT_PX = 512
PORTRAIT_BOX = 480  # the trimmed dragon is fitted into this square, centred, its feet on y = PORTRAIT_PX - 16


def ufo_keyed(path, bg, labels_y):
    """Whole illustration as RGBA: background keyed out, edge colours un-mixed from it, labels removed."""
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    bg = np.array(bg, np.float32)
    d = np.sqrt(((im - bg) ** 2).sum(-1))
    lo, hi = UFO_KEY
    alpha = np.clip((d - lo) / (hi - lo), 0, 1)
    a3 = alpha[..., None]
    rgb = np.clip(np.where(a3 > 0.01, (im - bg * (1 - a3)) / np.maximum(a3, 0.01), 0), 0, 255)
    rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    rgba[labels_y:] = 0
    return Image.fromarray(rgba, 'RGBA')


def ufo_sprites():
    full = {name: ufo_keyed(*src) for name, src in UFO_SOURCES.items()}
    for kind, (src, (cx, cy), r_out, (fx, fy, fr)) in UFO_SHIPS.items():
        unit = r_out * UFO_GLASS / fr  # source px per design unit
        x0, y0 = cx - fx * unit, cy - fy * unit
        im = full[src].crop((round(x0), round(y0), round(x0 + 100 * unit), round(y0 + 100 * unit)))  # outside = transparent
        px = UFO_SIZE[kind] * DENSITY
        save(f'enemy-ufo-{kind}.png', finalize(im.resize((px, px), Image.LANCZOS)))


def boss_recolor(a):
    """RGBA uint8 array of BOSS_SRC -> same array with the red body turned black (option A); alpha is kept."""
    B = BOSS_BLACK
    rgb = a[..., :3].astype(np.float32) / 255
    hsv = np.asarray(Image.fromarray(a[..., :3]).convert('HSV'), dtype=np.float32)
    h = hsv[..., 0] * 360 / 255
    s = hsv[..., 1] / 255
    lo, hi = B['hue']
    red = (h >= lo) | (h < hi)
    s0, s1 = B['sat']
    cx, cy, rx, ry, feather = BOSS_FACE_KEEP
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    keep = np.clip((np.hypot((xx - cx) / rx, (yy - cy) / ry) - 1) / feather, 0, 1)  # 0 on the face, 1 outside
    w = (red * np.clip((s - s0) / (s1 - s0), 0, 1) * keep)[..., None]
    lum = 0.3 * rgb[..., 0] + 0.59 * rgb[..., 1] + 0.11 * rgb[..., 2]
    black = np.clip(lum * B['gain'], 0, 1)[..., None] * np.array([1, 1, B['blue']]) + B['lift']
    out = a.copy()
    out[..., :3] = (np.clip(rgb * (1 - w) + black * w, 0, 1) * 255).round().astype(np.uint8)
    return out


def boss_dragon():
    src = SRC / BOSS_SRC
    if not src.exists():
        print('skip boss-dragon.png (no', src.name, ')')
        return None
    a = boss_recolor(np.array(Image.open(src).convert('RGBA')))
    x0, y0, x1, y1 = BOSS_NECK
    a[y0:y1, x0:x1, 3] = 0
    body = a[BOSS_CUT:]
    solid = body[:, :, 3] > 128
    ys = np.where(solid.any(axis=1))[0]
    xs = np.where(solid.any(axis=0))[0]
    box = (int(xs.min()), BOSS_CUT + int(ys.min()), int(xs.max()) + 1, BOSS_CUT + int(ys.max()) + 1)
    im = clean(Image.fromarray(a).crop(box).resize(BOSS_TEX, Image.LANCZOS))
    BOSS_OUT.parent.mkdir(parents=True, exist_ok=True)
    im.save(BOSS_OUT)
    print(BOSS_OUT.name, im.size, 'from box', box)
    return box


def boss_face_cracks(size, i):
    """ember-lit armour cracks for overlay i (2 = 25%, 3 = 0%); same seeds so the 0% cracks extend the 25% ones"""
    layer = Image.new('RGBA', size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(layer)
    for n, (cx, cy, first) in enumerate(DMG_CRACKS):
        if i + 1 < first:
            continue
        rr = np.random.default_rng(100 + n)
        ang = rr.uniform(0, 2 * np.pi)
        pts = [(cx, cy)]
        for _ in range(5 if i == 2 else 9):
            ang += rr.uniform(-0.7, 0.7)
            ln = rr.uniform(22, 34)
            pts.append((pts[-1][0] + np.cos(ang) * ln, pts[-1][1] + np.sin(ang) * ln))
        mid = pts[len(pts) // 2]
        bang = ang + rr.choice([-1, 1]) * 1.1
        br = [mid]
        for _ in range(3 if i == 2 else 5):
            bang += rr.uniform(-0.6, 0.6)
            br.append((br[-1][0] + np.cos(bang) * 18, br[-1][1] + np.sin(bang) * 18))
        for line, wd in ((pts, 13), (br, 9)):
            dr.line(line, fill=(30, 6, 6, 240), width=wd, joint='curve')
            dr.line(line, fill=(255, 150, 60, 220), width=4, joint='curve')  # ember glow inside the crack
    a = np.array(layer)
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    hx, hy, hr = DMG_FACE_HOLE
    a[..., 3] = np.where((xx - hx) ** 2 + (yy - hy) ** 2 < hr ** 2, 0, a[..., 3])
    return Image.fromarray(a, 'RGBA')


def boss_face_blood(box):
    """4 overlays (480x448, same crop as boss-dragon.png): the blood of each preview panel moved onto the source face,
    running drips drawn from the streak ends, and armour cracks on the last two.

    Blood kinds (measured on the preview: skin r/(g+b) <= 0.83, lips 2.35, streaks 2.3-13, smears 0.9-1.5):
    - core: streaks, splatter, crust -> grown by 1 px, full alpha, recoloured deep wet red (keeps the shading)
    - wash: red grime over the skin (r/(g+b) 0.88-1.02) -> up to 45% alpha, only on bright (skin) pixels
    Reference script with the same numbers: design-assets/boss-face-blood-proto.py (args: out-dir 2.0 1.6).
    """
    pv_path, src_path = SRC / DMG_PREVIEW, SRC / BOSS_SRC
    if box is None or not pv_path.exists() or not src_path.exists():
        print('boss face blood: skipped (missing', DMG_PREVIEW, 'or', BOSS_SRC + ')')
        return
    pv = np.asarray(Image.open(pv_path).convert('RGB'), dtype=np.float32)
    src = Image.open(src_path).convert('RGBA')
    src_alpha = np.asarray(src)[..., 3].astype(np.float32) / 255
    r, g, b = pv[..., 0], pv[..., 1], pv[..., 2]
    ratio = r / (g + b + 1)
    core = np.clip((ratio - 1.02) / 0.4, 0, 1) * np.clip((r - np.maximum(g, b) - 70) / 30, 0, 1)
    grown = np.asarray(Image.fromarray((core * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)), dtype=np.float32) / 255
    core = np.maximum(core, grown * 0.85)
    wash = np.clip((ratio - 0.88) / 0.14, 0, 1) * 0.45 * np.clip(((r + g + b) / 3 - 90) / 40, 0, 1)
    lum = (r + g + b) / 3 / 255
    wet = np.dstack([70 + 130 * lum, 18 * lum, 4 + 18 * lum])  # deep wet red, shading from the preview
    orig = np.dstack([r, g * 0.7, b * 0.7])  # wash keeps the preview colour, a little redder
    yy, xx = np.mgrid[0:pv.shape[0], 0:pv.shape[1]]
    A = np.array([[q[0], q[1], 1] for q in DMG_SOURCE_PTS], dtype=np.float64)
    fx, fy, frx, fry, feather = DMG_FACE
    lx, ly, lrx, lry = DMG_LIPS
    rng = np.random.default_rng(7)  # drip lengths: same output every run
    for i, dx in enumerate(DMG_PANEL_DX):
        e = np.sqrt(((xx - fx - dx) / frx) ** 2 + ((yy - fy) / fry) ** 2)
        lips = ((xx - lx - dx) / lrx) ** 2 + ((yy - ly) / lry) ** 2 <= 1
        inside = np.clip((1.0 - e) / feather, 0, 1) * ~lips
        c = np.clip(core * inside * DMG_GAIN, 0, 1)
        a = np.clip(np.maximum(core, wash) * inside * DMG_GAIN, 0, 1)
        k = np.clip(c * 1.2, 0, 1)[..., None]
        col = wet * k + orig * (1 - k)
        layer = Image.fromarray(np.dstack([np.clip(col, 0, 255), a * 255]).astype(np.uint8), 'RGBA').filter(ImageFilter.SMOOTH)
        # Image.transform maps output (source-image) coords -> input (preview) coords
        bx = np.array([p[0] + dx for p in DMG_PREVIEW_PTS]); by = np.array([p[1] for p in DMG_PREVIEW_PTS])
        coeffs = tuple(np.linalg.solve(A, bx)) + tuple(np.linalg.solve(A, by))
        warped = layer.transform(src.size, Image.AFFINE, coeffs, resample=Image.BICUBIC)
        strong = np.asarray(Image.fromarray((c * 255).astype(np.uint8)).transform(src.size, Image.AFFINE, coeffs, resample=Image.BILINEAR)) > 150
        # running blood: at the lowest point of each strong streak a tapering trail ending in a drop (stops at the face edge)
        dr = ImageDraw.Draw(warped)
        runs, cur = [], None
        for x in range(*DMG_DRIP_X):
            ys = np.nonzero(strong[DMG_BROW_Y:, x])[0]
            if len(ys) == 0:
                cur = None
                continue
            yb = DMG_BROW_Y + int(ys.max())
            if cur and abs(yb - cur[2]) < 8:
                cur[1], cur[2] = x, max(cur[2], yb)
            else:
                cur = [x, x, yb]
                runs.append(cur)
        for x0, x1, yb in runs:
            w = min(x1 - x0 + 1, 9)
            if w < 3:
                continue
            xc = (x0 + x1) / 2
            length = int((18 + 40 * rng.random()) * (i + 1) / 4 * DMG_DRIP)
            y = yb
            for step in range(length):
                yy2 = yb + step
                if yy2 >= src.size[1] or src_alpha[yy2, int(round(xc))] < 0.5:
                    break
                y = yy2
            if y - yb < 4:
                continue
            wl, wr = w * 0.5, w * 0.5 * 0.55
            dr.polygon([(xc - wl, yb - 2), (xc + wl, yb - 2), (xc + wr, y), (xc - wr, y)], fill=(128, 0, 10, 240))
            rd = max(2.0, w * 0.42)
            dr.ellipse([xc - rd, y - rd, xc + rd, y + rd * 1.3], fill=(118, 0, 8, 245))
        if i >= 2:
            warped.alpha_composite(boss_face_cracks(src.size, i))
        wa = np.array(warped)
        wa[..., 3] = (wa[..., 3].astype(np.float32) * src_alpha).astype(np.uint8)  # never outside the sprite
        x0, y0, x1, y1 = BOSS_NECK
        wa[y0:y1, x0:x1, 3] = 0  # same neck trim as the sprite
        out = clean(Image.fromarray(wa, 'RGBA').crop(box).resize(BOSS_TEX, Image.LANCZOS))
        path = BOSS_BLOOD_OUT / f'boss-dragon-blood-{i + 1}.png'
        out.save(path)
        print(path.name, out.size, 'blood px', int((np.array(out)[..., 3] > 0).sum()))


def waxball_cut(sheet, x0, x1):
    """One ball of the sheet: navy pixels connected to the crop's corners become transparent (dark hair inside stays)."""
    y0, y1 = WAX_ROWS
    crop = np.asarray(sheet.crop((x0 - 4, y0, x1 + 4, y1)).convert('RGB')).astype(int)
    r, g, b = crop[..., 0], crop[..., 1], crop[..., 2]
    navy = (0.3 * r + 0.59 * g + 0.11 * b < 45) & (b >= r)
    # Image.new (not fromarray): ImageDraw.floodfill silently does nothing on a read-only fromarray image
    m = Image.new('L', (crop.shape[1], crop.shape[0]))
    m.putdata(np.where(navy, 0, 255).astype(np.uint8).ravel().tolist())
    for c in ((0, 0), (m.width - 1, 0), (0, m.height - 1), (m.width - 1, m.height - 1)):
        ImageDraw.floodfill(m, c, 128)
    alpha = Image.fromarray(np.where(np.array(m) == 128, 0, 255).astype(np.uint8))
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))  # no navy halo, soft edge
    im = Image.fromarray(crop.astype(np.uint8)).convert('RGBA')
    im.putalpha(alpha)
    # gap=1: thin specks of the neighbouring ball sit only 2-3 columns off the edge
    return trim(drop_slivers(clean(im), gap=1))


def waxball_frames():
    src = SRC / WAX_SHEET
    if not src.exists():
        print('skip waxball (no', src.name, ')')
        return
    sheet = Image.open(src)
    WAX_OUT.mkdir(parents=True, exist_ok=True)
    for i, (x0, x1) in enumerate(WAX_RUNS):
        ball = waxball_cut(sheet, x0, x1)
        if ball.width > WAX_TEX or ball.height > WAX_TEX:
            ball = fit(ball, WAX_TEX, WAX_TEX)
        canvas = Image.new('RGBA', (WAX_TEX, WAX_TEX), (0, 0, 0, 0))
        # the ball's centre stays at the canvas centre: the squashed stages shrink around it
        canvas.alpha_composite(ball, ((WAX_TEX - ball.width) // 2, (WAX_TEX - ball.height) // 2))
        path = WAX_OUT / f'waxball-{i + 1}.png'
        canvas.save(path)
        print(path.name, canvas.size, 'ball', ball.size)


def wax_skills():
    d = SRC / 'waxball-boss-skills'
    if not d.exists():
        print('skip wax skills (no', d.name, ')')
        return
    for name, out, (w, h) in WAX_SKILLS:
        save(out, fit(trim(clean(Image.open(d / name))), w * DENSITY, h * DENSITY))
    name, out, (w, h) = WAX_WAVE
    save(out, trim(clean(Image.open(d / name))).resize((w * DENSITY, h * DENSITY), Image.LANCZOS))


def cover_screen(im):
    """Fill the screen; the overflow (top/bottom for these sources) is cut evenly."""
    W, H = SCREEN_PX
    s = max(W / im.width, H / im.height)
    r = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (r.width - W) // 2, (r.height - H) // 2
    return r.crop((x, y, x + W, y + H))


def tall_screen(im):
    """Whole image fitted to the screen height, centred; the sides are the same image stretched, blurred and darkened."""
    W, H = SCREEN_PX
    side = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(36))
    side = Image.blend(side, Image.new('RGB', (W, H), (8, 10, 25)), 0.55)
    s = H / im.height
    fit = im.resize((round(im.width * s), H), Image.LANCZOS)
    side.paste(fit, ((W - fit.width) // 2, 0))
    return side


def screen_backgrounds():
    SCREENS_OUT.mkdir(parents=True, exist_ok=True)
    for name, (src, mode, *top) in SCREENS.items():
        im = Image.open(SRC / src).convert('RGB')
        if top:
            head = Image.open(SRC / top[0]).convert('RGB')
            assert head.size == im.size, (name, head.size, im.size)
            im.paste(head.crop((0, 0, im.width, HOF_TOP_SEAM_Y)), (0, 0))
        out = cover_screen(im) if mode == 'cover' else tall_screen(im)
        out.save(SCREENS_OUT / name, quality=88, optimize=True)
        print(name, out.size)


def recolor_hue(im, from_deg, to_deg):
    """RGBA image with every hue turned by (to - from) degrees; saturation, value and alpha kept."""
    im = im.convert('RGBA')
    hsv = np.asarray(im.convert('RGB').convert('HSV')).copy()
    shift = round((to_deg - from_deg) % 360 / 360 * 255)
    hsv[..., 0] = ((hsv[..., 0].astype(np.int16) + shift) % 256).astype(np.uint8)
    out = Image.fromarray(hsv, 'HSV').convert('RGB').convert('RGBA')
    out.putalpha(im.getchannel('A'))
    return out


def dragon_skins():
    if not SKINS_SRC.exists():
        print('skip dragon skins')
        return
    leaf = Image.open(OUT / 'breath-leaf.png')
    for skin in SKIN_IDS:
        dst = SKINS_OUT / skin
        dst.mkdir(parents=True, exist_ok=True)
        for sub, names in SKIN_FILES.items():
            for name in names:
                src = SKINS_SRC / skin / sub / name
                ref = Image.open(OUT / name)
                im = Image.open(src)
                assert im.size == ref.size, (skin, name, im.size, ref.size)  # T03 swaps textures under the same keys
                if sub == 'flight':
                    boosted_flight(src).save(dst / name)
                else:
                    shutil.copyfile(src, dst / name)
        recolor_hue(leaf, SKIN_LEAF_FROM, SKIN_LEAF_HUE[skin]).save(dst / 'breath-leaf.png')
        print('skin', skin, len(list(dst.glob('*.png'))), 'files')
    dragon_portraits()
    stage_flights()


def boosted_flight(path):
    """A finished 91x112 flight frame with the same DRAGON_BOOST lift as the violet stage I frames (every skin and stage reads alike)."""
    return finalize(boost(Image.open(path).convert('RGBA'), **DRAGON_BOOST))


def ref_image_by_alt(alt):
    """An <img> embedded in the reference html as a data URI, found by its alt text."""
    html = (REF / 'sky_adventure_shop.html').read_text(encoding='utf-8')
    m = re.search(r'src="data:image/\w+;base64,([^"]+)" alt="' + re.escape(alt) + '"', html)
    assert m, alt
    return Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert('RGBA')


def shop_screen():
    """Reference background fitted to the screen height (x1.5), the left SHOP_BG_CROP_X px cut: platform on the left, sky on the right."""
    W, H = SCREEN_PX
    bg = Image.open(REF / 'assets' / 'background.webp').convert('RGB')
    s = H / bg.height
    r = bg.resize((round(bg.width * s), H), Image.LANCZOS)
    assert r.width >= SHOP_BG_CROP_X + W, r.size
    out = r.crop((SHOP_BG_CROP_X, 0, SHOP_BG_CROP_X + W, H))
    out.save(SCREENS_OUT / 'shop.jpg', quality=88, optimize=True)
    print('shop.jpg', out.size)


def shop_icons():
    SHOP_OUT.mkdir(parents=True, exist_ok=True)
    finalize(Image.open(REF / 'assets' / 'egg.webp').convert('RGBA')).save(SHOP_OUT / 'egg.png', optimize=True)  # 296x332 as it is
    for name, alt in SHOP_REF_ALTS.items():
        im = trim(clean(ref_image_by_alt(alt)))
        im.thumbnail((SHOP_ICON_PX, SHOP_ICON_PX), Image.LANCZOS)
        finalize(im).save(SHOP_OUT / name, optimize=True)
    print('shop icons', sorted(p.name for p in SHOP_OUT.glob('*.png')))


def drop_slivers(im, gap=8):
    """Keeps the heaviest run of columns / rows with pixels: bits of a neighbouring picture cut into the edge of a sheet crop go."""
    a = np.asarray(im).copy()
    for axis in (0, 1):  # 0: columns, 1: rows
        weight = (a[..., 3] > ALPHA_MIN).sum(axis=axis)
        idx = np.where(weight > 0)[0]
        if len(idx) == 0:
            continue
        runs, start = [], idx[0]
        for p, q in zip(idx[:-1], idx[1:]):
            if q - p > gap:
                runs.append((start, p))
                start = q
        runs.append((start, idx[-1]))
        lo, hi = max(runs, key=lambda r: weight[r[0]:r[1] + 1].sum())
        keep = np.zeros(len(weight), bool)
        keep[lo:hi + 1] = True
        if axis == 0:
            a[:, ~keep, 3] = 0
        else:
            a[~keep, :, 3] = 0
    return Image.fromarray(a, 'RGBA')


def fit_portrait(path):
    """Dragon art trimmed to its pixels and fitted into PORTRAIT_BOX on a PORTRAIT_PX square, centred, feet near the bottom."""
    im = trim(drop_slivers(clean(Image.open(path))))
    s = PORTRAIT_BOX / max(im.width, im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    out = Image.new('RGBA', (PORTRAIT_PX, PORTRAIT_PX), (0, 0, 0, 0))
    out.paste(im, ((PORTRAIT_PX - im.width) // 2, PORTRAIT_PX - 16 - im.height), im)
    return finalize(out)


def dragon_portraits():
    for skin in PORTRAIT_SKINS:
        dst = SKINS_OUT / skin
        dst.mkdir(parents=True, exist_ok=True)
        first = SRC / ('dragon-shop-character.png' if skin == 'violet' else f'dragon-shop-{skin}.png')
        fit_portrait(first).save(dst / 'shop-1.png', optimize=True)
        for stage in (2, 3):
            fit_portrait(SKINS_SRC / skin / 'evolution' / f'stage-{stage}.png').save(dst / f'shop-{stage}.png', optimize=True)
        old = dst / 'shop.png'  # 2026-12-16 portrait, replaced by shop-1.png
        if old.exists():
            old.unlink()


def stage_flights():
    ref = Image.open(OUT / 'player-dragon-0.png').size
    for skin in PORTRAIT_SKINS:
        for stage in (2, 3):
            src = SKINS_SRC / skin / 'evolution' / f'stage-{stage}-flight'
            dst = SKINS_OUT / skin / f'stage-{stage}'
            dst.mkdir(parents=True, exist_ok=True)
            for i in range(4):
                name = f'player-dragon-{i}.png'
                assert Image.open(src / name).size == ref, (skin, stage, name)  # T03 swaps them under the Player keys
                boosted_flight(src / name).save(dst / name)


def main():
    OUT.mkdir(parents=True, exist_ok=True)

    # dragon: 4 wing frames cropped by the union bbox so the body never shifts between frames
    # sliced from the 4-frame strip (543px each): the separate wing-up file was saved split in half
    strip = Image.open(SRC / 'dragon-flight-wing-frames.png')
    fw = strip.width // 4
    frames = [clean(strip.crop((i * fw, 0, (i + 1) * fw, strip.height))) for i in range(4)]  # up, mid, down, return
    boxes = [f.getbbox() for f in frames]
    union = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    h = 56 * DENSITY
    for i, f in enumerate(frames):
        c = f.crop(union)
        w = round(c.width * h / c.height)
        frame = boost(c.resize((w, h), Image.LANCZOS), **DRAGON_BOOST)
        save(f'player-dragon-{i}.png', frame)
        print(f'  mean rgb {mean_rgb(frame)}')

    early = clean(Image.open(SRC / 'dragon-attack-early-evolution-sheet.png'))
    save('breath-early-1.png', fit(trim(cell(early, 0)), 8 * DENSITY, 24 * DENSITY))
    save('breath-early-6.png', fit(middle_column(cell(early, 5)), 10 * DENSITY, 26 * DENSITY))
    save('breath-early-7.png', fit(middle_column(cell(early, 6)), 12 * DENSITY, 28 * DENSITY))
    save('breath-early-8.png', fit(middle_column(cell(early, 7)), 14 * DENSITY, 30 * DENSITY))

    odd = Image.open(SRC / 'dragon-attack-odd-evolution-sheet.png')
    save('breath-leaf.png', fit(leaf_from_odd_sheet(odd), 16 * DENSITY, 30 * DENSITY))

    evo = clean(Image.open(SRC / 'dragon-attack-evolution-sheet.png'))
    single = trim(cell(evo, 0))
    # (cell, line center x in the trimmed cell, line pitch): the middle line of each panel; measured from the flame cores
    # line width = line spacing (weapon.ts CRESCENT_SPACING_PX = 20) so neighbouring lines touch, as in the sheet
    for name, (i, cx, pitch), h in (
        ('breath-evo-3.png', (2, 155, 104), 44),   # Lv9-10, 3 lines
        ('breath-evo-4.png', (3, 140, 94), 46),    # Lv11-12, 4 lines
        ('breath-evo-5.png', (4, 202, 77), 48),    # Lv13, 5 lines
        ('breath-evo-14.png', (5, 214, 77), 50),   # Lv14
        ('breath-evo-15.png', (6, 212, 76), 52),   # Lv15
        ('breath-evo-16.png', (7, 218, 77), 54),   # Lv16
    ):
        save(name, stretch_to(shaped_column(cell(evo, i), cx, pitch, single), 20 * DENSITY, h * DENSITY))

    # Lv17-21: one capsule of each dragon-breath-level image (444x444, transparent). (center x, pitch, top, bottom) are
    # measured from the dragon emblems and the alpha>128 rows; size = image px x 0.285 (Lv17: 88 px pitch -> 25)
    for lv, (img, cx, pitch, y0, y1), (w, h) in (
        (17, ('dragon-breath-level-04.png', 176, 88, 143, 311), (25, 54)),  # 4 capsules
        (18, ('dragon-breath-level-05.png', 222, 73, 148, 295), (21, 48)),
        (19, ('dragon-breath-level-06.png', 222, 74, 144, 297), (21, 49)),
        (20, ('dragon-breath-level-07.png', 222, 75, 138, 299), (22, 52)),
        (21, ('dragon-breath-level-08.png', 223, 76, 134, 306), (22, 55)),
    ):
        save(f'breath-dragon-{lv}.png', stretch_to(capsule(SRC / img, cx, pitch, y0, y1), w * DENSITY, h * DENSITY))

    # Lv25+: violet wings beside the Lv21 capsules (mockup design-assets/mockup-lv22-skill/combo-A4.png), 53x63 units
    wing = violet_wing(SRC / 'dragon-violet-scale-spiral-skill-opposed-45-flipped-vertical.png', SRC / 'dragon-breath-level-08.png', 63 * DENSITY)
    save('breath-wing-l.png', wing)
    save('breath-wing-r.png', wing.transpose(Image.FLIP_LEFT_RIGHT))

    flame = trim(clean(Image.open(SRC / 'dragon-breath-projectile.png')))
    fh = 320 * DENSITY
    save('ult-dragon-flame.png', flame.resize((round(flame.width * fh / flame.height), fh), Image.LANCZOS))

    ufo_sprites()
    box = boss_dragon()
    boss_face_blood(box)
    waxball_frames()
    wax_skills()
    screen_backgrounds()
    if REF.exists():
        shop_screen()
        shop_icons()
    else:
        print('skip shop reference art')
    dragon_skins()


if __name__ == '__main__':
    main()
