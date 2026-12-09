# Task: T03 Lv17~21 용 문양 캡슐 브레스 (dragon-breath-level-04~08)

## Status: done

## Goal
Lv17~21 공격을 `design-assets/dragon-breath-level-04.png` ~ `08.png`(용 문양이 들어간 보라 캡슐 묶음)로 바꾼다. 레벨마다 이미지 하나를 쓴다.

- Lv17은 이미지대로 4줄이다. 4줄 전체 폭이 Lv16 5줄 폭과 같도록 한 발 폭을 키운다.
- Lv18~21은 5줄이고, 이미지가 커지는 만큼 탄도 조금씩 커진다.

사용자 요청: "17~21은 dragon-breath-level-04.png부터 08까지 5개 이미지를 공격스킬로. 지금 UI 반영해서. 이미지대로 4줄부터 시작하는데 4줄이 16렙 5줄 너비와 같게 한 발당 너비 증가."

## Decision Summary
- [결정 D03·D05](../../../decisions/2026-12-08-sheet-breath.md). T02가 끝난 상태에서 시작한다.
  - Lv16 5줄 폭은 5 × 20 = 100(기준 단위)이다.
  - 발사 빛 폭은 T02에서 이미 실제 줄 간격으로 계산한다.
- 이미지마다 캡슐 하나를 잘라 한 줄의 탄으로 쓴다. 텍스처 폭이 곧 줄 간격이라 캡슐이 이미지처럼 맞닿는다.

  | 레벨 | 이미지 | look | 텍스처 키 | 파일 | 줄 | 폭=간격 | 높이 | 판정(텍스처 px) | 한 발 피해 |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | 17 | 04 | `dragon17` | `bullet-dragon-17` | `breath-dragon-17.png` | 4 | 25 | 54 | 40×24 | 5.9 |
  | 18 | 05 | `dragon18` | `bullet-dragon-18` | `breath-dragon-18.png` | 5 | 21 | 48 | 34×24 | 4.9 |
  | 19 | 06 | `dragon19` | `bullet-dragon-19` | `breath-dragon-19.png` | 5 | 21 | 49 | 34×24 | 5.1 |
  | 20 | 07 | `dragon20` | `bullet-dragon-20` | `breath-dragon-20.png` | 5 | 22 | 52 | 36×24 | 5.3 |
  | 21 | 08 | `dragon21` | `bullet-dragon-21` | `breath-dragon-21.png` | 5 | 22 | 55 | 36×24 | 5.5 |

  - 크기 단위는 기준 단위다. 텍스처는 ×2 px, 월드는 ×1.4 px다.
  - 크기는 이미지 px × 0.285(= 25 / 88)로 정했다.
  - 한 번에 쏘는 화력: 23.6, 24.5, 25.5, 26.5, 27.5. Lv16(22.5)보다 줄지 않는다.
- 펫 탄(Lv17~), Lv22~24 진화(펫·궁극기는 Lv21 무기 = `dragon21`, 광선은 그대로), 관통, 발사 간격은 바뀌지 않는다.

## Implementation

### I01. 스프라이트 생성
- Related Files:
  - `app/scripts/prepare-sprites.py` :: `capsule`(new), `main`; modify
  - `app/public/assets/sprites/breath-dragon-17.png` ~ `breath-dragon-21.png`: new(생성물)

#### Details
- `stretch_to` 아래에 추가한다. `ImageDraw`·`ImageFilter`·`ImageChops` import는 T02에서 이미 추가했다.
  ```python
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
  ```
- `main()`의 `evo` 블록(T02) 다음, `flame = ...`(궁극기) 앞에 추가한다.
  ```python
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
  ```
  - 측정 근거:
    - 문양 중심
      - 04: [89, 176, 264, 352]
      - 05: [76, 150, 222, 294, 368]
      - 06: [76, 149, 222, 296, 371]
    - 07·08은 빛이 붙어 문양을 바로 찾을 수 없다. 그래서 보이는 x 범위를 5등분해 구했다.
      - 07: 35~410 → 간격 75, 가운데 222
      - 08: 33~413 → 간격 76, 가운데 223
    - 세로 범위: alpha > 128인 행
- 실행: `python3 -I app/scripts/prepare-sprites.py`. `git status`에는 새 5개 파일만 추가로 떠야 한다.

### I02. 텍스처 키와 로드
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys`; modify
  - `app/src/scenes/BootScene.ts` :: `preload`; modify

#### Details
- `CrescentInferno: 'bullet-crescent-inferno',` 다음에 추가한다.
  ```ts
  DragonBreath17: 'bullet-dragon-17',
  DragonBreath18: 'bullet-dragon-18',
  DragonBreath19: 'bullet-dragon-19',
  DragonBreath20: 'bullet-dragon-20',
  DragonBreath21: 'bullet-dragon-21',
  ```
- `preload`의 CrescentInferno 줄 다음에 추가한다.
  ```ts
  // Lv17-21: dragon-emblem capsules (design-assets/dragon-breath-level-04..08)
  this.load.image(TextureKeys.DragonBreath17, `${base}breath-dragon-17.png`);
  this.load.image(TextureKeys.DragonBreath18, `${base}breath-dragon-18.png`);
  this.load.image(TextureKeys.DragonBreath19, `${base}breath-dragon-19.png`);
  this.load.image(TextureKeys.DragonBreath20, `${base}breath-dragon-20.png`);
  this.load.image(TextureKeys.DragonBreath21, `${base}breath-dragon-21.png`);
  ```

### I03. 무기 규칙
- Related Files:
  - `app/src/logic/weapon.ts` :: `BulletLook`, `DRAGON_BREATH`(new), `buildSpec`; modify

#### Details
- `BulletLook`에서 `'crescentInferno'` 뒤에 `| 'dragon17' | 'dragon18' | 'dragon19' | 'dragon20' | 'dragon21'`을 추가한다.
- `CRESCENT_BY_LEVEL` 아래에 추가한다.
  ```ts
  /**
   * Lv17-21: dragon-emblem capsules (dragon-breath-level-04..08). Line spacing = capsule width so they touch.
   * Lv17 has 4 lines but is as wide as Lv16's five (4 x 25 = 5 x 20); damage keeps the volley power rising.
   */
  const DRAGON_BREATH: Record<number, { look: BulletLook; lines: number; spacing: number; damage: number }> = {
    17: { look: 'dragon17', lines: 4, spacing: 25, damage: 5.9 },
    18: { look: 'dragon18', lines: 5, spacing: 21, damage: 4.9 },
    19: { look: 'dragon19', lines: 5, spacing: 21, damage: 5.1 },
    20: { look: 'dragon20', lines: 5, spacing: 22, damage: 5.3 },
    21: { look: 'dragon21', lines: 5, spacing: 22, damage: 5.5 },
  };
  ```
- `buildSpec`의 마지막 return(Lv17~21)을 바꾼다.
  ```ts
  const d = DRAGON_BREATH[lv];
  return {
    intervalMs,
    shots: lines(d.lines, d.spacing),
    look: d.look,
    damage: d.damage,
    pierce: true,
    petShots: lv - (PET_START_LEVEL - 1),
    speed: PLAYER_BULLET_SPEED,
    pet2Shots: 0,
  };
  ```
  - `round1`이 다른 곳에서 쓰이지 않으면 지운다(`grep -n round1 app/src/logic/weapon.ts`). lint·tsc의 미사용 경고를 막기 위해서다.
- `buildEvolvedSpec`은 `buildSpec(21)`을 쓰므로 수정하지 않는다.

### I04. 색과 판정
- Related Files:
  - `app/src/config/crescent.ts` :: `CrescentLook`, `CRESCENT_STYLES`; modify
  - `app/src/scenes/GameScene.ts` :: `BULLET_TEXTURES`, `BULLET_BODIES`; modify

#### Details
- `CrescentLook`의 Extract 목록에 `'dragon17' | 'dragon18' | 'dragon19' | 'dragon20' | 'dragon21'`을 추가한다.
  - 이렇게 하면 발사 빛·스파크·관통 표시가 이 look들에도 적용된다.
- `CRESCENT_STYLES`:
  - `crescentInferno` 주석: `// Lv16`
  - 아래 다섯 줄을 추가한다. 기존 6색과 겹치지 않는다.
    ```ts
    dragon17: { color: 0xe879f9 }, // Lv17
    dragon18: { color: 0xf0abfc }, // Lv18
    dragon19: { color: 0xc4b5fd }, // Lv19
    dragon20: { color: 0xa78bfa }, // Lv20
    dragon21: { color: 0xf5d0fe }, // Lv21 (and Lv22-24 pet / ult evolutions)
    ```
- `GameScene.ts` `BULLET_TEXTURES`에 추가한다. 빠지면 `Record<BulletLook, string>` 때문에 tsc가 실패한다.
  ```ts
  dragon17: TextureKeys.DragonBreath17,
  dragon18: TextureKeys.DragonBreath18,
  dragon19: TextureKeys.DragonBreath19,
  dragon20: TextureKeys.DragonBreath20,
  dragon21: TextureKeys.DragonBreath21,
  ```
- `BULLET_BODIES`에 추가한다(텍스처 폭의 약 80%).
  ```ts
  dragon17: { w: 40, h: 24 },
  dragon18: { w: 34, h: 24 },
  dragon19: { w: 34, h: 24 },
  dragon20: { w: 36, h: 24 },
  dragon21: { w: 36, h: 24 },
  ```
- 발사 빛은 T02에서 줄 간격을 계산하므로 손대지 않는다.
  - Lv17: (3×25 + 22) × 1.4 = 135.8px
  - Lv21: (4×22 + 22) × 1.4 = 154px

### I05. 단위 테스트
- Related Files:
  - `app/test/logic/weapon.test.ts`, `app/test/config/crescent.test.ts`; modify

#### Details
- 줄 수:
  ```ts
  expect(counts).toEqual([1, 2, 3, 3, 3, 5, 5, 5, 3, 3, 4, 4, 5, 5, 5, 5, 4, 5, 5, 5, 5]);
  ```
- 오프셋 테스트에서 `offsets(21)`과 Lv22 pet 줄을 바꾸고, Lv17·18을 추가한다.
  ```ts
  expect(offsets(17)).toEqual([-37.5, -12.5, 12.5, 37.5]); // 4 lines as wide as Lv16's 5
  expect(offsets(18)).toEqual([-42, -21, 0, 21, 42]);
  expect(offsets(21)).toEqual([-44, -22, 0, 22, 44]);
  expect(getWeaponSpec(22, 'pet').shots.map((s) => s.offsetX)).toEqual([-44, -22, 0, 22, 44]);
  ```
- look 표: `[21, 'crescentInferno']` → `[16, 'crescentInferno']`만 남기고, 아래 행들을 추가한다.
  ```ts
  [17, 'dragon17'],
  [18, 'dragon18'],
  [19, 'dragon19'],
  [20, 'dragon20'],
  [21, 'dragon21'],
  ```
- 피해 표: `[17, 4.7]` → `[17, 5.9]`. `[19, 5.1]`, `[21, 5.5]`는 그대로다.
- 새 it를 추가한다.
  ```ts
  it('Lv17 four dragon capsules span as wide as Lv16 five lines', () => {
    const width = (lv: number, lineWidth: number) => {
      const o = offsets(lv);
      return o[o.length - 1] - o[0] + lineWidth;
    };
    expect(width(17, 25)).toBe(width(16, 20)); // 100
  });
  ```
- `crescent.test.ts`: `expect(new Set(colors).size).toBe(6);` → `toBe(11)`. Lv9~21 루프는 그대로 통과해야 한다.

### I06. e2e
- Related Files:
  - `app/e2e/effects.mjs`, `app/e2e/weapon-powerups.mjs`; modify

#### Details
- `effects.mjs` 텍스처 루프(T02에서 바꾼 형식)의 마지막 Lv21 항목을 아래 두 항목으로 바꾼다.
  ```js
  [17, 'bullet-dragon-17', 50, 108, 40], [21, 'bullet-dragon-21', 44, 110, 36]
  ```
- `weapon-powerups.mjs` 루프:
  - 레벨 목록 `[1, 4, 6, 9, 14, 21]` → `[1, 4, 6, 9, 14, 17, 21]`
  - expected 맵에 `17: 4`를 추가한다.
  - look 검사를 바꾼다.
    ```js
    const breath = (k) => k.startsWith('bullet-crescent') || k.startsWith('bullet-dragon');
    t.check(`Lv${lv} shot count, straight, look`, st.n >= expected && st.n % expected === 0 && st.straight && st.keys.every((k) => breath(k) === (lv >= 9)), { ...st, expected });
    ```
    - 기존 `const crescent = lv >= 9;` 줄은 지운다.
  - check를 추가한다.
    ```js
    if (lv === 17) t.check('Lv17: 4 dragon capsules as wide as Lv16 (±52.5px)', st.keys.includes('bullet-dragon-17') && st.spread >= 102 && st.spread <= 108, st);
    if (lv === 21) t.check('Lv21 uses the brightest dragon capsules', st.keys.includes('bullet-dragon-21'), st);
    ```
    - spread 계산: 3 × 25 × 1.4 = 105
  - 1행 주석의 `Weapon levels 1/4/6/9/14/21` → `1/4/6/9/14/17/21`
- 그 밖에 Lv17~21 줄 수를 5로 가정한 e2e를 확인한다. combat은 Lv21만 써서 `% 5`가 그대로 맞는다.
  - `grep -n "powerLevel = 1[7-9]\|powerLevel = 2[0-1]" app/e2e/*.mjs`

### I07. README
- Related Files:
  - `README.md` :: `- **무기**` 항목; modify

#### Details
- `→ 펫이 1초마다 위로 직선 탄 1~5발(17~21, 탄 피해 4.7~5.5)`를 바꾼다.
  - 변경: `→ 용 문양 캡슐 브레스 4·5·5·5·5줄(17~21, 4줄인 Lv17도 Lv16 5줄과 같은 폭, 탄 피해 5.9·4.9~5.5) + 펫이 1초마다 위로 직선 탄 1~5발`

## Acceptance Criteria
- [ ] Lv17~21 탄이 04~08 이미지의 용 문양 캡슐로 보이고, 이미지처럼 맞닿는다. 옆선이 잘린 곳이 없다.
- [ ] Lv17은 4줄이고, 전체 폭이 Lv16 5줄과 같다(약 140px, 월드).
- [ ] 레벨이 올라도 한 번에 쏘는 화력이 줄지 않는다(23.6 → 27.5).
- [ ] Lv22~24 펫·궁극기 진화는 Lv21 캡슐을 쓰고, 광선 진화는 그대로다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) 전체 e2e `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1` (백그라운드) — `all suites passed`, 모든 FPS ≥ 55
  - 알려진 간헐 실패는 해당 스위트만 다시 돌린다: "100s has defender", "40s has charger", combat "2 unlock schedule"/"7 ultimate", mines "all ship kinds appear", "Lv1 shot count", effects 드래곤 날갯짓 프레임.
- 육안 확인: `weapon-powerups-lv17.png`, `weapon-powerups-lv21.png`, `combat-stress.png`
  - 캡슐 문양이 보이는지 본다.
  - 4줄과 5줄의 폭을 비교한다.
  - 옆선 직선 잘림이 없는지 본다.
- 텍스처 크기:
  ```bash
  python3 -I -c "from PIL import Image;[print(lv, Image.open(f'app/public/assets/sprites/breath-dragon-{lv}.png').size) for lv in range(17,22)]"
  ```
  - 기대값: (50,108), (42,96), (42,98), (44,104), (44,110)

## Commit Message
```text
feat(weapon): Lv17-21 dragon-emblem capsule breath from the level 04-08 art

Plan: 2026-12-08-sheet-breath
Phase: P01-sheet-breath
Task: T03-dragon-breath-17-21

- one capsule per line cut from dragon-breath-level-04..08, soft stadium mask, HD textures
- Lv17 4 lines 25 wide (= Lv16 five-line width), Lv18-21 5 lines 21-22 wide; damage keeps volley power rising
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 139e530
