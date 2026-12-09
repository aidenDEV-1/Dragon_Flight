# Task: T02 Lv9~16 보라 브레스를 시트 칸대로, 굵게 맞붙여

## Status: done

## Goal
Lv9~16 보라 브레스를 `design-assets/dragon-attack-evolution-sheet.png`의 줄 수가 같은 칸에서 한 줄씩 잘라 만든다. 지금 문제와 바꿀 점은 아래와 같다.

- 지금 Lv9~13은 모두 한 줄짜리 그림(칸 0)을 쓴다.
- Lv14~16은 5줄 칸의 가운데를 직선으로 잘라서, 양옆 빛이 칼로 자른 듯 끊긴다.
- 바꾼 뒤:
  - 옆선이 잘린 곳 없이 둥근 불꽃 모양이다.
  - 그림 폭과 줄 간격이 같아(20, 월드 28px) 시트처럼 줄이 맞닿는다.
  - 지금보다 굵다(5줄 폭 118 → 140px).

사용자 요청: "9~16까지 dragon-attack-evolution-sheet.png처럼 스킬이 나오게. UI 커진 것도 반영해서."

## Decision Summary
- [결정 D02·D03·D04](../../../decisions/2026-12-08-sheet-breath.md).
- 줄 수·피해·발사 간격은 그대로다(3·3·4·4·5·5·5·5줄).
- 그림과 색 구간 매핑을 줄 수 기준으로 바꾼다.

  | 레벨 | 줄 수 | look | 시트 칸 | 텍스처 파일 | 크기(기준 단위) |
  | --- | --- | --- | --- | --- | --- |
  | 9, 10 | 3 | `crescent` | 칸 2 | `breath-evo-3.png` | 20×44 |
  | 11, 12 | 4 | `crescentAmber` | 칸 3 | `breath-evo-4.png` | 20×46 |
  | 13 | 5 | `crescentOrange` | 칸 4 | `breath-evo-5.png` | 20×48 |
  | 14 | 5 | `crescentEmber` | 칸 5 | `breath-evo-14.png` | 20×50 |
  | 15 | 5 | `crescentBlaze` | 칸 6 | `breath-evo-15.png` | 20×52 |
  | 16~21 | 5 | `crescentInferno` | 칸 7 | `breath-evo-16.png` | 20×54 |

  - Lv17~21은 T03에서 바뀐다.
- 텍스처는 2배 밀도(`DENSITY = 2`)다. 스프라이트 scale은 기존과 같은 `PLAYER_SPRITE_SCALE`(0.7)이라, 월드 크기는 기준 단위 × 1.4다. 예: 폭 20 → 28px.

## Implementation

### I01. 스프라이트 생성 (prepare-sprites.py)
- Related Files:
  - `app/scripts/prepare-sprites.py` :: `shaped_column`(new), `stretch_to`(new), `main`; modify
  - `app/public/assets/sprites/breath-evo-3.png`, `breath-evo-4.png`, `breath-evo-5.png`: new(생성물)
  - `breath-evo-14.png`, `breath-evo-15.png`, `breath-evo-16.png`: modify(재생성)
  - `breath-evo-9.png`: delete(`git rm`, 더 이상 쓰지 않음)

#### Details
- import 줄을 바꾼다.
  - 지금: `from PIL import Image, ImageEnhance, ImageStat`
  - 변경: `from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageStat`(`ImageDraw`는 T03에서 쓴다)
- 맨 위 docstring과 주석의 낡은 크기를 고친다.
  - `- frames / projectiles are trimmed and sized for the 480x800 game at 1x` → `- frames / projectiles are trimmed and sized in 1x units, saved at DENSITY (2x) pixels`
  - `# textures are drawn at 2x pixels: the game renders the 576x768 world on a 2x canvas ...` → `# textures are drawn at 2x pixels: the game renders the 720x768 world on a 2x canvas (app/src/logic/artScale.ts RENDER_SCALE)`
- `middle_column` 정의 아래에 두 함수를 추가한다.
  ```python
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
  ```
- `main()`의 `evo = ...` 블록을 통째로 바꾼다. 지금은 `breath-evo-9/14/15/16`을 저장하는 4줄이다.
  ```python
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
      ('breath-evo-16.png', (7, 218, 77), 54),   # Lv16 (and Lv17-21 until T03)
  ):
      save(name, stretch_to(shaped_column(cell(evo, i), cx, pitch, single), 20 * DENSITY, h * DENSITY))
  ```
  - 측정 근거: `cell(evo, i)`를 trim한 좌표에서 어두운 불꽃 머리의 중심이다.
    - 칸 2: [50, 155, 258]
    - 칸 3: [48, 140, 233, 329]
    - 칸 4: [48, 124, 202, 280, 355]
    - 칸 5: [60, 137, 214, 290, 366]
    - 칸 6: [61, 137, 212, 288, 364]
    - 칸 7: [62, 140, 218, 294, 370]
  - pitch는 이웃 중심 사이 평균 거리다.
- 실행: 저장소 루트에서 `python3 -I app/scripts/prepare-sprites.py`.
  - 이어서 `git rm app/public/assets/sprites/breath-evo-9.png`.
  - 다른 스프라이트는 바이트가 그대로여야 한다(`git status`에 위 파일만 떠야 함).
- **함정:** `save()` 안의 `finalize`(alpha < 40 → 0)는 유지한다. 지우면 흐린 마스크의 옅은 테두리가 남는다.

### I02. 텍스처 로드
- Related Files:
  - `app/src/scenes/BootScene.ts` :: `preload`; modify

#### Details
- 세 줄을 바꾼다(키는 그대로).
  ```ts
  this.load.image(TextureKeys.Crescent, `${base}breath-evo-3.png`); // Lv9-10, 3 lines
  this.load.image(TextureKeys.CrescentAmber, `${base}breath-evo-4.png`); // Lv11-12, 4 lines
  this.load.image(TextureKeys.CrescentOrange, `${base}breath-evo-5.png`); // Lv13, 5 lines
  ```
- Ember/Blaze/Inferno 줄은 파일명이 그대로다(내용만 재생성).

### I03. 무기 규칙
- Related Files:
  - `app/src/logic/weapon.ts` :: `CRESCENT_SPACING_PX`, `CRESCENT_EARLY`; modify
  - `app/src/config/crescent.ts` :: `CRESCENT_STYLES` 주석; modify

#### Details
- `CRESCENT_SPACING_PX`:
  ```ts
  /** Lv9+ violet breath lines: line spacing = breath width (20), so the lines touch like the design sheet (5 lines: ±40px) */
  export const CRESCENT_SPACING_PX = 20;
  ```
- `CRESCENT_EARLY`의 look을 줄 수 기준으로 바꾼다. 줄 수와 피해는 그대로다.
  ```ts
  /** Lv9-13: look follows the line count (sheet panel 2/3/4); levels that add no line raise damage instead */
  const CRESCENT_EARLY: Record<number, { lines: number; look: BulletLook; damage: number }> = {
    9: { lines: 3, look: 'crescent', damage: 3.0 },
    10: { lines: 3, look: 'crescent', damage: 3.2 },
    11: { lines: 4, look: 'crescentAmber', damage: 3.2 },
    12: { lines: 4, look: 'crescentAmber', damage: 3.4 },
    13: { lines: 5, look: 'crescentOrange', damage: 3.4 },
  };
  ```
- `crescent.ts` 색 주석:
  - `crescent: { color: 0xe9d5ff }, // Lv9-10`
  - `crescentAmber: { color: 0xd8b4fe }, // Lv11-12`
  - `crescentOrange: { color: 0xc084fc }, // Lv13`
  - 색 값은 그대로다.

### I04. 판정과 발사 빛
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `BULLET_BODIES`, `fireWeapon`(발사 빛 폭); modify

#### Details
- `BULLET_BODIES`의 crescent 6종을 `{ w: 28, h: 22 }` → `{ w: 32, h: 24 }`로 바꾼다(텍스처 px, 월드 22.4×16.8).
  - 위 주석 끝에 한 줄 덧붙인다: `// breath lines: 32 of the 40px-wide texture, so the touching lines leave ~6px gaps`
  - 오프셋 코드 `body.setOffset((bullet.width - hb.w) / 2, 2 * RENDER_SCALE)`는 그대로다. x 오프셋은 (40 − 32) / 2 = 4가 된다.
- 발사 빛 폭은 고정 상수 대신 이번 사격의 실제 줄 간격으로 계산한다. 이렇게 해야 T03에서 Lv17(간격 25)·Lv20(간격 22)에도 그대로 맞는다.
  - 지금:
    ```ts
    this.muzzleFlash.scaleX = (muzzleFlashWidthPx(spec.shots.length, CRESCENT_SPACING_PX) * PLAYER_ART_SCALE) / (MUZZLE_FLASH.textureWidth * RENDER_SCALE);
    ```
  - 변경:
    ```ts
    const n = spec.shots.length;
    const spacing = n > 1 ? (spec.shots[n - 1].offsetX - spec.shots[0].offsetX) / (n - 1) : CRESCENT_SPACING_PX;
    this.muzzleFlash.scaleX = (muzzleFlashWidthPx(n, spacing) * PLAYER_ART_SCALE) / (MUZZLE_FLASH.textureWidth * RENDER_SCALE);
    ```
  - `CRESCENT_SPACING_PX` import는 n = 1 대비로 계속 쓰므로 남긴다.

### I05. 단위 테스트
- Related Files:
  - `app/test/logic/weapon.test.ts`; modify

#### Details
- `'spaces capsules 10px and violet lines 16px apart, symmetric around the ship'`
  - 이름의 `16px` → `20px`
  - 기대값:
    ```ts
    expect(offsets(9)).toEqual([-20, 0, 20]);
    expect(offsets(11)).toEqual([-30, -10, 10, 30]);
    expect(offsets(13)).toEqual([-40, -20, 0, 20, 40]);
    expect(offsets(21)).toEqual([-40, -20, 0, 20, 40]);
    expect(getWeaponSpec(22, 'pet').shots.map((s) => s.offsetX)).toEqual([-40, -20, 0, 20, 40]);
    ```
- look 표(`it.each`): `[10, 'crescent']`, `[11, 'crescentAmber']`, `[12, 'crescentAmber']`, `[13, 'crescentOrange']`로 바꾼다. 나머지 행은 그대로다.
- `app/test/config/crescent.test.ts`는 바뀌지 않는다(색 6개, Lv9~21 모두 crescent).

### I06. e2e
- Related Files:
  - `app/e2e/effects.mjs`, `app/e2e/weapon-powerups.mjs`; modify

#### Details
- `effects.mjs` 텍스처 루프(16행 부근)를 바꾼다. 항목에 판정 폭 `hbw`(텍스처 px)를 넣어 T03에서도 같은 루프를 쓴다.
  ```js
  for (const [lv, key, tw, th, hbw] of [[9, 'bullet-crescent', 40, 88, 32], [10, 'bullet-crescent', 40, 88, 32], [12, 'bullet-crescent-amber', 40, 92, 32], [14, 'bullet-crescent-ember', 40, 100, 32], [15, 'bullet-crescent-blaze', 40, 104, 32], [16, 'bullet-crescent-inferno', 40, 108, 32], [21, 'bullet-crescent-inferno', 40, 108, 32]]) {
  ```
  - check:
    ```js
    t.check(`Lv${lv} breath texture + ${(hbw * 0.7).toFixed(1)}x16.8 hitbox`, st.key === key && st.w === tw && st.h === th && Math.abs(st.bw - hbw * 0.7) < 0.01 && Math.abs(st.bh - 16.8) < 0.01 && st.ox === (tw - hbw) / 2 && st.oy === 4, st);
    ```
  - 1행 주석의 `14x11 hitbox` → `16x12 hitbox (32x24 texture px)`
- 발사 빛 check 두 개:
  - Lv9: 이름 `'Lv9 muzzle flash: light violet, 3 lines 20px apart (x1.4: 87px), in front of the ship'`, 조건의 `f9.w === 76` → `f9.w === 87`. 계산: (2×20 + 22) × 1.4 = 86.8.
  - Lv13: 이름 `'Lv13 muzzle flash spans 5 lines 20px apart (x1.4: 143px)'`, 조건 `f13.w === 120` → `f13.w === 143`. 계산: (4×20 + 22) × 1.4 = 142.8.
- `weapon-powerups.mjs` Lv14 check:
  ```js
  if (lv === 14) t.check('Lv14 violet breath spans ±56px', st.spread >= 108 && st.spread <= 116, st);
  ```
  - 계산: ±40 × 1.4 = ±56, 폭 112.

### I07. README
- Related Files:
  - `README.md` :: `- **무기**` 항목; modify

#### Details
- `관통 보라 브레스 3·3·4·4·5줄(9~13, 줄 간격 16px로 넓게, 피해 3.0~3.4, ...)`의 `줄 간격 16px로 넓게`를 `디자인 시트처럼 굵은 불꽃이 맞닿게 줄 간격 20px`로 바꾼다.
- `더 강해지는 보라 브레스(14~16, 피해 3.5~4.5)` → `시트의 화려한 5줄로 바뀌는 보라 브레스(14~16, 피해 3.5~4.5)`

## Acceptance Criteria
- [ ] Lv9~16 브레스가 시트 칸처럼 굵고 둥근 불꽃이며, 옆선이 직선으로 잘린 곳이 없다.
- [ ] 줄이 맞닿아 보이고, 5줄 폭은 약 140px(월드)이다.
- [ ] 줄 수·피해·발사 간격은 전과 같다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs effects weapon-powerups enemies combat` — `all suites passed`, FPS ≥ 55
- 육안 확인: `app/e2e/out/effects-crescent-lv9.png`, `effects-crescent-lv16.png`, `weapon-powerups-lv9.png`, `weapon-powerups-lv14.png`
  - 옆선 직선 잘림이 없어야 한다.
  - 줄이 맞닿아야 한다.
  - 불꽃이 지나치게 뚱뚱해 보이면 높이(44~54)를 +4씩 올려 다시 생성하고 Progress에 적는다.
- 텍스처 파일 크기:
  ```bash
  python3 -I -c "from PIL import Image;[print(n, Image.open(f'app/public/assets/sprites/{n}').size) for n in ['breath-evo-3.png','breath-evo-4.png','breath-evo-5.png','breath-evo-14.png','breath-evo-15.png','breath-evo-16.png']]"
  ```
  - 기대값: (40, 88), (40, 92), (40, 96), (40, 100), (40, 104), (40, 108)

## Commit Message
```text
feat(weapon): Lv9-16 breath cut from the sheet panels, thicker and touching

Plan: 2026-12-08-sheet-breath
Phase: P01-sheet-breath
Task: T02-sheet-breath-9-16

- each level uses one line of the sheet panel with its line count, rounded with the single-flame silhouette (no straight cuts)
- line spacing 16 -> 20 = breath width, hitbox 32x24 texture px; muzzle flash follows the volley's real spacing
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
