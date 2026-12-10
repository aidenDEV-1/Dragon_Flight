# Task: T08 피분수(Codex 이미지) + 체력에 따라 점점 번지는 얼굴 피

## Status: done

## Goal
보스가 탄에 맞을 때마다 맞은 자리에서 Codex로 만든 피분수 그림(`boss-blood-fountain-hp-*.png`)이 짧게 솟았다 사라진다. 그림 크기는 지금 체력 단계에 맞춘다. 피 방울 입자(6방울)도 함께 튄다.

드래곤 보스 얼굴에는 Codex 미리보기(`boss-hp-persistent-face-damage-preview.png`)의 피 자국을 진하게(피 철철 흐르는 느낌) **원본 보스 얼굴**(`dragon-boss-face-direct-photo-centered-elongated.png`)에 옮겨 그린다. 피 자국은 체력이 줄수록 75→50→25→0% 그림 쪽으로 **연속해서** 짙어진다. 경계에서 한 번에 바뀌지 않는다. 75/50/25% 경계를 넘는 순간에는 얼굴에서 큰 분수가 한 번 터진다.

플레이어는 모두 성인이고, 사용자가 직접 요청했다(D09, D10, D12).

## Decision Summary
- 결정: [D09](../../../decisions/2026-12-09-dragon-boss.md)(입자 양), [D10](../../../decisions/2026-12-09-dragon-boss.md)(얼굴 피 = 미리보기에서 옮긴 자국, 연속 변화), [D12](../../../decisions/2026-12-09-dragon-boss.md)(분수 이미지 사용법).
- 선행:
  - T01: `boss_dragon()`이 자른 영역 `box`를 돌려줘야 한다. 이 Task에서 반환값을 추가한다.
  - T02: `Boss.dragon`, `bossArtScale`, `BOSS_ART`, `BOSS_DRAGON_URL` glob.
  - T07: 맞았을 때만 `onBulletHitBoss`가 불린다.
- **쓰는 이미지 / 쓰지 않는 이미지**:
  - 얼굴 피: `design-assets/boss-hp-persistent-face-damage-preview.png`(1754×897, 4칸 = 75/50/25/0% HP)에서 **피 색 픽셀만** 뽑는다. 미리보기의 얼굴은 원본과 다르게 생겼다. 그래서 눈·눈·입 3점을 맞추는 아핀 변환으로 원본 얼굴 위치에 옮긴다. 사진 자체는 바꾸지 않는다.
  - 피분수: `design-assets/boss-blood-fountain-hp-75.png`, `-hp-50.png`, `-hp-25.png`, `-hp-00-break.png`(각 724×724 투명).
  - 쓰지 않음: `dragon-boss-face-hp-75/50/25/00-defeated.png`, `dragon-boss-face-direct-photo-centered-elongated-hp-damage-sheet.png`, `boss-gore-face-fountain-preview.png`, `boss-blood-fountain-evolution-*.png`(보기용 시안).
- **파일 위치·git**:
  - 얼굴 피 오버레이 4장 → `app/src/assets/boss/boss-dragon-blood-{1..4}.png`(480×448). 사용자 얼굴 위치·윤곽에 맞춰 만든 파일이므로 **git 제외**다. T01의 `app/src/assets/boss/*` 규칙에 이미 포함된다.
  - 분수 4장 → `app/public/assets/sprites/blood-fountain-{1..4}.png`(362×362). 사진이 없으므로 **커밋**한다. 도형 보스(공개 배포본)에도 분수가 나온다.
- **연속 변화 방식**: 보스 스프라이트 위에 같은 크기·같은 배율의 오버레이 이미지 4장을 겹쳐 둔다. 매 프레임 체력 비율로 두 장의 알파를 정한다(아래 `faceBlend`).
  - 아래 단계 그림은 알파 1로 깔린다.
  - 다음 단계 그림이 그 위에 0→1로 서서히 덮인다.
  - 25%·0% 오버레이에는 드래곤 갑옷의 금(미리보기 0% 칸의 금 간 몸 표현)도 그려 넣는다. 미리보기의 드래곤은 우리 그림과 모양이 달라 옮길 수 없으므로 정해 둔 자리에 직접 그린다.
  - 위치는 물리 계산이 끝난 뒤(`POST_UPDATE`)에 맞춘다. 그래야 스프라이트보다 한 프레임 늦게 따라가지 않는다.
- 얼굴 좌표(텍스처 px 480×448, T01 측정): 얼굴 중심 (240, 358), 턱 끝 (240, 397), 입 (240, 364).

## Implementation

### I01. 에셋 만들기(prepare-sprites.py)

- Related Files:
  - `app/scripts/prepare-sprites.py` :: `boss_dragon`(반환값 추가), `DMG_*` 상수, `BOSS_BLOOD_OUT`, `boss_face_blood`, `FOUNTAIN_SRC`, `blood_fountains`, `main` — modify
  - `app/scripts/prepare-sprites.py` :: `clean`, `save`, `SRC`, `ROOT`, `BOSS_SRC`, `BOSS_NECK`, `BOSS_TEX` — read-only
  - `app/src/assets/boss/README.md` — modify(T01 파일. 오버레이 4장 설명 한 줄 추가)

#### Details
- `boss_dragon()` 마지막에 `return box` 추가(T01 코드의 `box = (x0, BOSS_CUT + ..., ...)`). 원본이 없어 일찍 끝나는 경로가 있다면 그 경로는 `return None`.
- 상수(`BOSS_TEX` 아래):
  ```python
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

  # Blood fountains (T08): Codex art, one per hp stage + the death break; committed (no photo)
  FOUNTAIN_SRC = ('boss-blood-fountain-hp-75.png', 'boss-blood-fountain-hp-50.png',
                  'boss-blood-fountain-hp-25.png', 'boss-blood-fountain-hp-00-break.png')  # 724x724 RGBA
  FOUNTAIN_TEX = 362  # texture px (2x); app/src/logic/bossGore.ts FOUNTAIN.textureSize
  ```
- 함수(아래 코드는 시험 스크립트로 결과를 확인한 것과 같은 계산이다):
  ```python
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


  def blood_fountains():
      for i, name in enumerate(FOUNTAIN_SRC):
          im = Image.open(SRC / name).convert('RGBA').resize((FOUNTAIN_TEX, FOUNTAIN_TEX), Image.LANCZOS)
          save(f'blood-fountain-{i + 1}.png', im)
  ```
  - `ImageFilter`는 파일 맨 위 import에 이미 있다.
  - 이 계산은 시험 스크립트 `design-assets/boss-face-blood-proto.py`(git 제외, 인자 `<출력폴더> 2.0 1.6`)와 같은 숫자다. 그 결과(`dmg-transfer-final.png`, `dmg-game-size-final-2x.png`)를 사용자에게 보여 주고 확정했다. 결과가 다르게 보이면 이 스크립트를 돌려 비교한다.
  - 시행착오(되풀이하지 말 것): 1차 단순 빨강 비율은 너무 연함. 비율 기준을 낮추면 피부까지 빨개짐(피부 최대 0.83). 줄기를 픽셀째 아래로 밀어 늘리면 끝이 네모난 막대가 됨 → 줄기 끝에서 가늘어지는 물줄기+방울을 직접 그린다.
  - `ImageDraw`도 파일 맨 위 import에 이미 있다.
  - 미리보기 4칸의 얼굴 위치는 패널 1 기준 x 오프셋 0/422/845/1271, y 0이다(눈 띠 템플릿 매칭으로 잼, 상관 0.76~1.0).
- `main()`의 `ufo_sprites()` 다음:
  ```python
  box = boss_dragon()  # T01 call: keep its return value
  boss_face_blood(box)
  blood_fountains()
  ```
  (T01이 `main`에 넣은 `boss_dragon()` 호출을 이 형태로 바꾼다. 같은 함수를 두 번 부르지 않는다.)
- `app/src/assets/boss/README.md`에 추가:
  ```markdown
  - `boss-dragon-blood-1..4.png`: 얼굴 피 자국 오버레이(75/50/25/0% HP). `design-assets/boss-hp-persistent-face-damage-preview.png`에서 피 색만 뽑아 원본 얼굴 위치로 옮긴 것. 같은 스크립트가 만든다. 없으면 얼굴 피 없이 동작.
  ```
- 실행: 저장소 루트에서 `python3 -I app/scripts/prepare-sprites.py`.
  - 기존 스프라이트도 다시 저장된다. 다른 PNG가 바뀌었는지 `git status --short app/public`으로 확인하고, 새 분수 4장 외에 바뀐 파일은 `git checkout`으로 되돌린다.

### I02. 순수 규칙 `bossGore.ts`

- Related Files:
  - `app/src/logic/bossGore.ts` :: `BLOOD`, `FACE`, `FOUNTAIN`, `faceDamageStage`, `faceBlend`, `hitFountain` — new
  - `app/test/logic/bossGore.test.ts` — new

#### Details
```ts
// Boss gore (adults only, requested): blood fountains and drops, face blood that builds up with damage, death pieces (T09).
// Pure: must not import phaser.

export const BLOOD = {
  perHit: 6,
  stageBurst: 40,
  maxAlive: 300,
  /** Phaser degrees: 270 = up; an 80° fan */
  angleMin: 230,
  angleMax: 310,
  speedMin: 120,
  speedMax: 260,
  stageSpeedMax: 380,
  gravityY: 600,
  lifespanMinMs: 500,
  lifespanMaxMs: 900,
  /** below 25% hp: one drop falls from the chin this often (dragon only) */
  dripEveryMs: 120,
  depth: 10, // above the boss (9); the player (10 too) is created earlier, sparks are 12
} as const;

/** face points in the dragon texture (480x448 px) */
export const FACE = { cx: 240, cy: 358, chinY: 397, mouthY: 364 } as const;

/** Codex fountain images (blood-fountain-1..4: hp 75 / 50 / 25 / death break), drawn bottom-centred at the hit */
export const FOUNTAIN = {
  textureSize: 362,
  /** burst point of the art: 645 / 724 from the top */
  originY: 0.89,
  /** world px width of the whole image for a bullet hit */
  hitWidth: 110,
  /** hp above 75%: the smallest fountain at 70% */
  cleanFactor: 0.7,
  stageUpWidth: 220,
  breakWidth: 340,
  /** bullet-hit fountains alive at once; the oldest is removed first */
  maxHitAlive: 4,
  growMs: 110,
  holdMs: 60,
  fadeMs: 180,
  bigFadeMs: 450,
  /** starts squashed to this vertical scale and grows up to 1 */
  startScaleY: 0.35,
  depth: 10,
} as const;

/** 0 = clean (> 75% hp), 1 (<= 75%), 2 (<= 50%), 3 (<= 25%) */
export function faceDamageStage(hp: number, maxHp: number): 0 | 1 | 2 | 3 {
  const r = maxHp > 0 ? hp / maxHp : 0;
  if (r > 0.75) return 0;
  if (r > 0.5) return 1;
  if (r > 0.25) return 2;
  return 3;
}

/**
 * Face blood overlays (0..3 = boss-dragon-blood-1..4) for an hp ratio: `lo` is drawn at full alpha (-1 = none)
 * and `hi` on top at alpha `t`, so the marks build up continuously: 100% clean -> 75% = overlay 0 -> 50% = 1 -> 25% = 2 -> 0% = 3.
 */
export function faceBlend(hp: number, maxHp: number): { lo: -1 | 0 | 1 | 2; hi: 0 | 1 | 2 | 3; t: number } {
  const f = maxHp > 0 ? Math.min(1, Math.max(0, hp / maxHp)) : 0;
  if (f >= 0.75) return { lo: -1, hi: 0, t: (1 - f) / 0.25 };
  if (f >= 0.5) return { lo: 0, hi: 1, t: (0.75 - f) / 0.25 };
  if (f >= 0.25) return { lo: 1, hi: 2, t: (0.5 - f) / 0.25 };
  return { lo: 2, hi: 3, t: (0.25 - f) / 0.25 };
}

/** which fountain image (0..2) and how wide for a bullet hit at a face stage */
export function hitFountain(stage: 0 | 1 | 2 | 3): { index: 0 | 1 | 2; width: number } {
  if (stage === 0) return { index: 0, width: FOUNTAIN.hitWidth * FOUNTAIN.cleanFactor };
  return { index: (stage - 1) as 0 | 1 | 2, width: FOUNTAIN.hitWidth };
}
```
- 테스트(`bossGore.test.ts`):
  1. `faceDamageStage`: `(350,350)` 0, `(263,350)` 0, `(262.5,350)` 1, `(175,350)` 2, `(87.5,350)` 3, `(0,350)` 3, `(10,0)` 3.
  2. `faceBlend`:
     - `(350,350)` → `{lo:-1, hi:0, t:0}`
     - `(306.25,350)`(87.5%) → t 0.5(`toBeCloseTo`)
     - `(262.5,350)` → `{lo:0, hi:1, t:0}`
     - `(210,350)`(60%) → lo 0, hi 1, t 0.6
     - `(87.5,350)` → `{lo:2, hi:3, t:0}`
     - `(0,350)` → `{lo:2, hi:3, t:1}`
     - `(-5,350)` → t 1(음수 방어)
     - `(10,0)` → `{lo:2, hi:3, t:1}`
  3. **연속성**: f를 1→0으로 0.001씩 내리며 "보이는 양" `(lo + 1) + t`를 계산한다. 이 값이 줄지 않고(단조 증가) 한 걸음에 0.01보다 크게 뛰지 않는다. 75/50/25% 경계에서 `lo+1+t`가 양쪽에서 같다(예: 75%에서 1+0 = 0+1).
  4. `hitFountain(0)` → `{index:0, width:77}`, `(1)` → `{0,110}`, `(2)` → `{1,110}`, `(3)` → `{2,110}`.
  5. `BLOOD.angleMin < 270 && 270 < BLOOD.angleMax`.

### I03. 텍스처 키와 불러오기(BootScene)

- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys` — modify
  - `app/src/scenes/BootScene.ts` :: `BOSS_BLOOD_URLS`(new), `preload`, `create`, `TEXTURES`(BloodDrop) — modify

#### Details
- keys.ts `TextureKeys`에 추가:
  ```ts
  BossBlood1: 'boss-dragon-blood-1',
  BossBlood2: 'boss-dragon-blood-2',
  BossBlood3: 'boss-dragon-blood-3',
  BossBlood4: 'boss-dragon-blood-4',
  BossDragonDead: 'boss-dragon-dead',
  BloodFountain1: 'blood-fountain-1',
  BloodFountain2: 'blood-fountain-2',
  BloodFountain3: 'blood-fountain-3',
  BloodFountain4: 'blood-fountain-4',
  BloodDrop: 'blood-drop',
  ```
- keys.ts 맨 아래(`TextureKeys` 정의 뒤). BootScene·boss.ts·GameScene이 모두 여기서 import한다. 그래서 import가 순환하지 않는다:
  ```ts
  /** face blood overlays 1..4 (hp 75/50/25/0%) and Codex fountains 1..4 (hp 75/50/25/break) */
  export const BOSS_BLOOD_KEYS = [TextureKeys.BossBlood1, TextureKeys.BossBlood2, TextureKeys.BossBlood3, TextureKeys.BossBlood4] as const;
  export const FOUNTAIN_KEYS = [TextureKeys.BloodFountain1, TextureKeys.BloodFountain2, TextureKeys.BloodFountain3, TextureKeys.BloodFountain4] as const;
  ```
- BootScene 모듈 상단, T02의 `BOSS_DRAGON_URL` 옆:
  ```ts
  /** face blood overlays (gitignored, app/src/assets/boss/boss-dragon-blood-1..4.png); used only when all 4 exist */
  const BOSS_BLOOD_URLS: string[] = Object.entries(
    import.meta.glob('../assets/boss/boss-dragon-blood-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>,
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, url]) => url);
  ```
  - import: `BOSS_BLOOD_KEYS, FOUNTAIN_KEYS`(`../config/keys`).
- `preload`(분수는 커밋된 스프라이트):
  ```ts
  FOUNTAIN_KEYS.forEach((key, i) => this.load.image(key, `${base}blood-fountain-${i + 1}.png`));
  if (BOSS_DRAGON_URL && BOSS_BLOOD_URLS.length === BOSS_BLOOD_KEYS.length) {
    BOSS_BLOOD_KEYS.forEach((key, i) => this.load.image(key, BOSS_BLOOD_URLS[i]));
  }
  ```
- `create`(UFO 텍스처·`bakeFaces` 뒤): 죽는 순간 그림(T09 조각용) = 드래곤 + 피 3 + 피 4. 죽을 때 화면의 겹침(lo=2 알파 1, hi=3 알파 1)과 같다.
  ```ts
  if (this.textures.exists(TextureKeys.BossDragon) && this.textures.exists(TextureKeys.BossBlood4)) {
    const img = (key: string) => this.textures.get(key).getSourceImage() as CanvasImageSource & { width: number; height: number };
    const base = img(TextureKeys.BossDragon);
    if (this.textures.exists(TextureKeys.BossDragonDead)) this.textures.remove(TextureKeys.BossDragonDead);
    const tex = this.textures.createCanvas(TextureKeys.BossDragonDead, base.width, base.height);
    if (tex) {
      tex.context.drawImage(base, 0, 0);
      tex.context.drawImage(img(TextureKeys.BossBlood3), 0, 0);
      tex.context.drawImage(img(TextureKeys.BossBlood4), 0, 0);
      tex.refresh();
    }
  }
  ```
- 피 방울 텍스처: `TEXTURES` 배열에 Graphics 항목으로 추가.
  ```ts
  {
    // boss blood drop (T08): dark red with a small highlight
    key: TextureKeys.BloodDrop,
    density: RENDER_SCALE,
    width: 8,
    height: 8,
    draw: (g) => {
      g.fillStyle(0x9b0010);
      g.fillCircle(4, 4, 3.5);
      g.fillStyle(0xd32f2f, 0.9);
      g.fillCircle(3, 3, 1.2);
    },
  },
  ```

### I04. 보스 얼굴 오버레이(`Boss`)

- Related Files:
  - `app/src/entities/boss.ts` :: `Boss.faceStage`, `Boss.faceLayers`, `Boss.updateFace`, `Boss.syncFace`, `Boss.facePoint`, `constructor`, `destroy` — modify

#### Details
- 필드:
  ```ts
  /** highest face damage stage reached (0..3); every boss tracks it (fountain size), only the dragon shows face blood */
  faceStage: 0 | 1 | 2 | 3 = 0;
  /** dragon face blood overlays (boss-dragon-blood-1..4), stacked over the sprite; empty without the files */
  readonly faceLayers: Phaser.GameObjects.Image[] = [];
  private readonly scene: Phaser.Scene;
  ```
- constructor 끝(T02가 텍스처·배율·몸통을 정한 **뒤**):
  ```ts
  this.scene = world.scene;
  if (this.dragon && BOSS_BLOOD_KEYS.every((k) => world.scene.textures.exists(k))) {
    for (const key of BOSS_BLOOD_KEYS) {
      this.faceLayers.push(world.scene.add.image(this.sprite.x, this.sprite.y, key).setScale(this.sprite.scaleX).setDepth(9).setAlpha(0));
    }
    // after the physics step moved the sprite, so the overlays never lag a frame behind
    world.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncFace, this);
  }
  ```
  - 같은 depth(9)에서는 나중에 만든 것이 위에 그려지므로 오버레이가 보스 그림 위에 온다.
- 메서드:
  ```ts
  /** Overlays follow the sprite; alphas from the hp ratio (continuous), times the sprite's own alpha (invulnerable blink). */
  private syncFace(): void {
    if (!this.alive || this.faceLayers.length === 0) return;
    const { lo, hi, t } = faceBlend(this.health.hp, this.health.maxHp);
    const a = this.sprite.alpha;
    this.faceLayers.forEach((img, i) => {
      img.setPosition(this.sprite.x, this.sprite.y);
      img.setAlpha((i === lo ? 1 : i === hi ? t : 0) * a);
    });
  }

  /** Raises faceStage when the hp ratio crosses 75/50/25% (may skip stages). Returns true when it went up. */
  updateFace(): boolean {
    const next = faceDamageStage(this.health.hp, this.health.maxHp);
    if (next <= this.faceStage) return false;
    this.faceStage = next;
    return true;
  }

  /** world point of a face texture row (dragon); the sprite centre for the drawn boss */
  facePoint(texY: number): { x: number; y: number } {
    if (!this.dragon) return { x: this.sprite.x, y: this.sprite.y };
    const k = bossArtScale(this.kind);
    return { x: this.sprite.x, y: this.sprite.y + (texY - BOSS_ART.textureHeight / 2) * k };
  }
  ```
- `destroy()`:
  ```ts
  destroy(): void {
    this.alive = false;
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncFace, this);
    this.faceLayers.forEach((img) => img.destroy());
    this.faceLayers.length = 0;
    this.sprite.destroy();
  }
  ```
- import: `faceBlend, faceDamageStage`(`../logic/bossGore`), `BOSS_BLOOD_KEYS`(`../config/keys`), `bossArtScale, BOSS_ART`(`../logic/bossArt`, T02에서 이미 import했을 수 있음).
- 장면이 재시작될 때(`scene.restart`) 보스 스프라이트는 장면과 함께 사라지지만 `destroy()`는 안 불릴 수 있다. `POST_UPDATE` 리스너는 장면 이벤트에 붙어 있고 `syncFace`가 `this.alive`와 `faceLayers`만 보므로 오류는 없다. 다만 리스너가 쌓이지 않게 GameScene의 `shutdown` 정리 루틴에서 `this.boss?.destroy()`를 부르는지 확인한다. 이미 부르면 그대로 두고, 아니면 이 Task에서 추가한다(`this.events.once(Phaser.Scenes.Events.SHUTDOWN, ...)`가 있는 곳).

### I05. 게임에 붙이기(GameScene)

- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드 `blood`, `bloodBurst`, `hitFountains`, `fountainFlip`, `nextBloodDripAtMs`; `create`; `spawnFountain`(new); `onBulletHitBoss`; `onBossDamaged`; `update`(턱 드립) — modify

#### Details
- 필드:
  ```ts
  private blood!: Phaser.GameObjects.Particles.ParticleEmitter;
  private bloodBurst!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** bullet-hit fountains alive (oldest first), capped at FOUNTAIN.maxHitAlive */
  private hitFountains: Phaser.GameObjects.Image[] = [];
  /** alternates the fountain mirror without using Math.random (spawn sequences in e2e stay the same) */
  private fountainFlip = false;
  private nextBloodDripAtMs = 0;
  ```
- `create`(스파크 이미터 만든 바로 뒤):
  ```ts
  const bloodConfig = (speedMax: number, maxAlive: number): Phaser.Types.GameObjects.Particles.ParticleEmitterConfig => ({
    speed: { min: BLOOD.speedMin, max: speedMax },
    angle: { min: BLOOD.angleMin, max: BLOOD.angleMax },
    gravityY: BLOOD.gravityY,
    lifespan: { min: BLOOD.lifespanMinMs, max: BLOOD.lifespanMaxMs },
    scale: { start: ENEMY_SPRITE_SCALE * 1.2, end: ENEMY_SPRITE_SCALE * 0.6 },
    alpha: { start: 1, end: 0.25 },
    emitting: false,
    maxAliveParticles: maxAlive,
  });
  this.blood = this.add.particles(0, 0, TextureKeys.BloodDrop, bloodConfig(BLOOD.speedMax, BLOOD.maxAlive)).setDepth(BLOOD.depth);
  this.bloodBurst = this.add.particles(0, 0, TextureKeys.BloodDrop, bloodConfig(BLOOD.stageSpeedMax, 120)).setDepth(BLOOD.depth);
  this.hitFountains = [];
  this.fountainFlip = false;
  this.nextBloodDripAtMs = 0;
  ```
  - 일반 블렌드: `blendMode`를 지정하지 않는다. ADD면 빨강이 형광으로 뜬다.
- 새 메서드:
  ```ts
  /**
   * A Codex blood fountain (index 0..3 = hp 75/50/25/break) whose burst point sits at (x, y): grows up, then fades.
   * capped = a bullet-hit fountain (at most FOUNTAIN.maxHitAlive; the oldest goes first).
   */
  private spawnFountain(index: 0 | 1 | 2 | 3, x: number, y: number, width: number, capped: boolean): Phaser.GameObjects.Image {
    if (capped) {
      while (this.hitFountains.length >= FOUNTAIN.maxHitAlive) {
        const old = this.hitFountains.shift()!;
        this.tweens.killTweensOf(old);
        old.destroy();
      }
    }
    const k = width / FOUNTAIN.textureSize;
    this.fountainFlip = !this.fountainFlip;
    const img = this.add
      .image(x, y, FOUNTAIN_KEYS[index])
      .setOrigin(0.5, FOUNTAIN.originY)
      .setDepth(FOUNTAIN.depth)
      .setScale(k, k * FOUNTAIN.startScaleY)
      .setFlipX(this.fountainFlip);
    if (capped) this.hitFountains.push(img);
    this.tweens.add({ targets: img, scaleY: k, duration: FOUNTAIN.growMs, ease: 'Quad.easeOut' });
    this.tweens.add({
      targets: img,
      alpha: 0,
      delay: FOUNTAIN.growMs + FOUNTAIN.holdMs,
      duration: capped ? FOUNTAIN.fadeMs : FOUNTAIN.bigFadeMs,
      onComplete: () => {
        const i = this.hitFountains.indexOf(img);
        if (i >= 0) this.hitFountains.splice(i, 1);
        img.destroy();
      },
    });
    return img;
  }
  ```
  - tween으로 사라지므로 일시정지(Pause 장면이 이 장면을 멈춤) 동안 분수도 멈춘다.
- `onBulletHitBoss`: `this.hitSpark(bullet.x, bullet.y, shot.color);` 다음 줄:
  ```ts
  this.blood.explode(BLOOD.perHit, bullet.x, bullet.y);
  const f = hitFountain(this.boss.faceStage);
  this.spawnFountain(f.index, bullet.x, bullet.y, f.width, true);
  ```
  (`faceStage`는 직전 피해까지 반영된 값이다. 이번 탄으로 단계가 바뀌면 다음 탄부터 큰 그림.)
- `onBossDamaged`: `if (r.dead) {...}` 블록 **뒤**(살아 있을 때만):
  ```ts
  if (this.boss?.updateFace()) {
    // stage up (75/50/25%): a big fountain of the new stage from the chin, plus drops
    const p = this.boss.facePoint(FACE.chinY);
    this.spawnFountain((this.boss.faceStage - 1) as 0 | 1 | 2, p.x, p.y, FOUNTAIN.stageUpWidth, false);
    this.bloodBurst.explode(BLOOD.stageBurst, p.x, p.y);
    this.cameras.main.shake(120, 0.004);
  }
  ```
  - 궁극기 한 방으로 단계를 건너뛰면 도달한 단계의 그림 하나만 터진다.
- 25% 이하 턱 드립(`update`에서 `this.boss.update(this.world, dt)` 호출 바로 뒤):
  ```ts
  if (this.boss && this.boss.dragon && this.boss.faceStage === 3 && this.run.elapsedMs >= this.nextBloodDripAtMs) {
    this.nextBloodDripAtMs = this.run.elapsedMs + BLOOD.dripEveryMs;
    const p = this.boss.facePoint(FACE.chinY);
    this.blood.emitParticleAt(p.x, p.y, 1);
  }
  ```
  (`this.boss`가 그 줄에서 null일 수 있으므로 조건 맨 앞에서 확인한다. 게임 시간 변수가 `this.run.elapsedMs`가 아니면 그 위치에서 쓰는 이름에 맞춘다.)
- import: `BLOOD, FACE, FOUNTAIN, hitFountain`(`../logic/bossGore`), `FOUNTAIN_KEYS`(`../config/keys`).

### I06. e2e

- Related Files:
  - `app/e2e/boss-gunship.mjs` — modify

#### Details
- 보스 체력을 직접 깎는 기존 지점(`s.boss.hit(...)` 등으로 P2 이하로 만드는 곳) 바로 뒤:
  ```js
  // gore: face stage rises with damage, face blood builds up (dragon), Codex fountains appear and hit fountains are capped
  await t.game((s) => s.damageBoss(s.boss.health.maxHp * 0.3, s.run.elapsedMs, true));
  await t.sleep(80); // overlays are set on POST_UPDATE
  const gore = await t.game((s) => {
    const b = s.boss;
    for (let i = 0; i < 8; i += 1) s.spawnFountain(0, b.sprite.x, b.sprite.y, 77, true);
    const L = b.faceLayers;
    return {
      stage: b.faceStage,
      layers: L.length,
      a0: L[0]?.alpha ?? 0,
      a1: L[1]?.alpha ?? 0,
      capped: s.hitFountains.length,
      big: s.children.list.filter((o) => o.texture && String(o.texture.key).startsWith('blood-fountain') && !s.hitFountains.includes(o)).length,
      drops: s.blood.getAliveParticleCount() + s.bloodBurst.getAliveParticleCount(),
      w: b.sprite.body.width,
    };
  });
  t.check(
    'boss gore: stage up, fountains (stage-up + hit cap 4), blood drops, face blood builds (dragon)',
    gore.stage >= 1 && gore.capped === 4 && gore.big >= 1 && gore.drops > 0 && (gore.layers === 0 || (gore.layers === 4 && gore.a0 >= gore.a1 && gore.a0 > 0)),
    gore,
  );
  ```
  - 오버레이 파일이 없는 환경(CI·공개본)은 `layers === 0`으로 통과한다.
  - `damageBoss`가 페이즈를 바꿀 수 있다. 기존 페이즈 체크 순서를 깨지 않도록 이미 보스를 깎는 지점 **뒤**에 둔다.
- 스크린샷: 위 체크 직후 `await t.sleep(120)` 뒤 `await t.page.screenshot({ path: `${OUT}/boss-gore.png` })`.

## 구현 때 바뀐 점
- `faceBlend` 테스트: 75%·25% 정확히 경계에서는 함수가 윗 구간 끝(`t = 1`)을 돌려준다. 보이는 양(`lo + 1 + t`)이 아랫 구간 시작과 같으므로, 경계값은 보이는 양으로 비교하고 경계 바로 아래(262.4, 87.4)에서 `lo/hi`를 확인한다.
- e2e gore 체크: 기존 지점에서 30%를 더 깎으면 2단계(약 30%)가 된다. 그래서 "첫 겹 ≥ 둘째 겹" 대신 `alphas[stage - 1] > 0`(그 단계의 아래 겹이 켜짐)으로 본다. `phase 2 transition` 체크 바로 뒤에 넣었다.
- GameScene `SHUTDOWN`에서 `this.boss?.destroy()`를 부르도록 추가했다(I04에서 확인하라고 한 부분, 원래 없었음).

## Acceptance Criteria
- [ ] 보스에 탄이 맞을 때마다 맞은 자리에서 Codex 분수 그림이 아래에서 위로 솟았다가(약 0.35초) 사라지고, 피 방울 6개가 함께 튄다. 피격 모양 밖(T07)에서는 아무것도 나오지 않는다.
- [ ] 분수 크기: 체력 >75%는 hp-75 그림을 70%로, 75~50%는 hp-75, 50~25%는 hp-50, 25% 이하는 hp-25. 탄 피격 분수는 동시에 4개까지.
- [ ] 75/50/25% 경계를 넘는 순간 턱에서 그 단계의 큰 분수와 방울 40개가 터지고 화면이 살짝 흔들린다.
- [ ] 드래곤 얼굴: 원본 얼굴 그대로 위에 미리보기의 피 자국이 체력에 따라 서서히 짙어진다. 경계에서 갑자기 바뀌지 않고, 입술은 빨갛게 덧칠되지 않는다.
- [ ] 25%·0% 단계에서 날개·어깨·발톱·등 갑옷에 안쪽이 불씨처럼 빛나는 금이 보인다(얼굴 위에는 없음).
- [ ] 피가 연하지 않다: 눈·이마에서 시작한 진한 피 줄기가 아래로 길게 흘러내리고(25% 이하에서 턱 근처까지), 피부에 붉은 얼룩이 번진다. 얼굴 가장자리에 타원 경계선이 보이지 않고, 피가 보스 그림 밖으로 나가지 않는다.
- [ ] 25% 이하에서 턱에서 피가 계속 떨어진다(드래곤만).
- [ ] 오버레이가 보스를 정확히 따라다니고(움직일 때 어긋남 없음), 무적 깜빡임 때 함께 깜빡인다.
- [ ] 오버레이 파일이 없으면 얼굴 피 없이 정상 동작한다(분수·방울은 나옴).
- [ ] 후반 탄막에서도 FPS ≥ 55(e2e fps 체크들).

## Validation
- `python3 -I app/scripts/prepare-sprites.py`(저장소 루트)
  - 출력에 `boss-dragon-blood-1..4.png` 480×448과 blood px 개수가 나오고, 1 < 4 순으로 늘어난다.
  - `blood-fountain-1..4.png` 362×362가 나온다.
- `python3 -I -c "from PIL import Image; im=Image.open('app/src/assets/boss/boss-dragon-blood-4.png'); print(im.getpixel((240,364))[3])"` — 0(입술 제외).
- `git status --short --untracked-files=all app/src/assets/boss` — `README.md` 변경만 보이고 PNG는 안 보인다.
- `cd app && npx vitest run test/logic/bossGore.test.ts` — 통과
- `cd app && npm test && npm run build` — 통과
- `cd app && node e2e/run-all.mjs` — 전부 통과. 특히 fps 체크(effects·combat·boss-*)를 본다.
- 육안 결과 이미지:
  - `design-assets/boss-face-blood-stages.png`: 임시 e2e 스크립트로 포격함 보스를 띄운다. 체력을 100/87/75/62/50/37/25/12%로 바꿔 가며 보스 영역을 캡처하고(각 캡처 전 80ms 대기), 원래 크기와 2배 확대를 나란히 붙인다.
  - `app/e2e/out/boss-gore.png`
  - 둘 다 `open`으로 띄워 사용자에게 보여 준다.

## Commit Message
```text
feat(boss): Codex blood fountains on hits and face blood that builds with damage

Plan: 2026-12-09-dragon-boss
Phase: P01-dragon-boss
Task: T08-blood-face-damage

- prepare-sprites: blood fountains (hp 75/50/25/break, committed) and 4 face blood
  overlays lifted from the Codex preview onto the source face (gitignored)
- Each hit shows the current stage's fountain (4 at once max) and 6 drops; crossing
  75/50/25% bursts a big fountain from the chin; under 25% the chin drips
- The dragon's face blood (thick streaks, running drips, armour cracks at 25%/0%)
  fades in continuously with the hp ratio (overlays synced after the physics step)
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
