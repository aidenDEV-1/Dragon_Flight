# Task: T01 Lv4~8 초록 잎(타원형) 공격 단계

## Status: done

## Goal
기본 캡슐(Lv1~3)과 보라 브레스(Lv9~) 사이에 시안(`design-assets/dragon-attack-odd-evolution-sheet.png`)의 초록 잎 공격을 넣는다.
- Lv4·5: 가운데 캡슐 + 잎 2장.
- Lv6~8: 가운데 캡슐(점점 굵게) + 잎 4장.

사용자는 "기본 공격과 보라색 공격 사이에 타원형 공격 넣는 걸 까먹었다, 레벨당 공격 스킬 매칭을 다시 해 달라"고 요청했다.

## Decision Summary
- [결정 D01·D02](../../../decisions/2026-12-08-weapon-looks.md):
  - Lv9 이후와 레벨 상한(1차 보스 전 Lv8)은 그대로 둔다.
  - 잎은 한 발(volley) 안에서 캡슐과 다른 텍스처를 쓰므로 `ShotSpec.look`(샷별 외형)를 추가한다. `WeaponSpec.look`은 가운데 캡슐 외형으로 남긴다. 이렇게 하면 기존 테스트·e2e의 `look` 검사가 대부분 유지된다.
- `design-assets/`는 커밋하지 않는다(gitignore). 생성된 `app/public/assets/sprites/breath-leaf.png`만 커밋한다.

## Implementation

### I01. 잎 스프라이트 생성
- Related Files:
  - `app/scripts/prepare-sprites.py` :: `main`, new `leaf_from_odd_sheet` — 잎 스프라이트 생성; modify
  - `app/public/assets/sprites/breath-leaf.png` — 생성물(16×30); new

#### Details
- 이 시트는 다른 시트와 달리 **패널 배경이 불투명한 남색**이다. 그래서 `clean()`(alpha<40 제거)만으로는 배경이 남는다. 밝기로 알파를 만든다.
- `def boost(...)` 위에 함수를 추가한다.
  ```python
  def leaf_from_odd_sheet(sheet):
      """Green leaf (the 'ellipse' shot) from the odd-evolution sheet, whose panels have an opaque navy background.

      The left leaf of panel 2 is cropped left of the capsule; its left half is mirrored so the capsule never shows.
      Alpha comes from brightness: navy background -> 0, the pale leaf -> 255.
      """
      c = sheet.convert('RGBA').crop((690, 170, 850, 530))
      px = c.load()
      for y in range(c.height):
          for x in range(c.width):
              r, g, b, _ = px[x, y]
              m = (r + g + b) / 3
              px[x, y] = (r, g, b, 0 if m < 110 else min(255, int((m - 110) * 255 / 70)))
      c = trim(c)
      half = c.crop((0, 0, c.width // 2 + c.width % 2, c.height))
      leaf = Image.new('RGBA', (half.width * 2, c.height), (0, 0, 0, 0))
      leaf.paste(half, (0, 0))
      leaf.paste(half.transpose(Image.FLIP_LEFT_RIGHT), (half.width, 0))
      return leaf
  ```
- `main()`의 `evo = ...` 블록 바로 앞(early 블록 뒤)에 추가한다.
  ```python
  odd = Image.open(SRC / 'dragon-attack-odd-evolution-sheet.png')
  save('breath-leaf.png', fit(leaf_from_odd_sheet(odd), 16, 30))
  ```
- 루트에서 `python3 -I app/scripts/prepare-sprites.py`를 실행한다.
  - 모든 스프라이트가 다시 생성되므로 `git status`로 **`breath-leaf.png`만 새로 생기고 나머지 png는 바이트가 그대로인지** 확인한다. 바뀐 파일이 있으면 `git checkout -- app/public/assets/sprites/<file>`로 되돌린다.
  - 계획 때 같은 코드로 미리 만들어 본 결과: trim 뒤 159×335, fit 뒤 14×30(16×30 캔버스 가운데). 위가 뾰족하고 연두~흰색인 잎 모양이다.
- 확인: 10배 확대 미리보기를 scratchpad에 저장하고(`Image.resize((160,300), Image.NEAREST)`) Read로 본다. 남색 사각형 배경이 남아 있으면 안 된다.

### I02. 텍스처 키·로드
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys` — `Leaf` 키; modify
  - `app/src/scenes/BootScene.ts` :: `preload` — 잎 로드; modify
  - `app/src/config/constants.ts` :: `COLORS` — `leaf` 색; modify

#### Details
- `keys.ts`: `PlayerBolt7: 'bullet-player-7',` 다음 줄에 `Leaf: 'bullet-leaf',`를 추가한다.
  - `'bullet-crescent'`로 시작하면 안 된다. e2e가 `startsWith('bullet-crescent')`로 보라인지 판별한다.
- `BootScene.preload`: `this.load.image(TextureKeys.PlayerBolt7, ...)` 다음 줄에 추가한다.
  ```ts
  this.load.image(TextureKeys.Leaf, `${base}breath-leaf.png`); // Lv4-8 side shots (green leaf)
  ```
- `constants.ts` `COLORS`: `beam: 0x40c4ff,` 다음에 `leaf: 0x86efac,`를 추가한다.

### I03. 무기 규칙
- Related Files:
  - `app/src/logic/weapon.ts` :: `BulletLook`, `ShotSpec`, `buildSpec`, new `LEAF_OFFSETS_PX`, `LEAF_STAGE` — 잎 단계; modify

#### Details
- `BulletLook` 유니온의 `'bolt7'` 뒤에 `| 'leaf'`를 추가한다.
- `ShotSpec`에 선택 필드를 추가한다.
  ```ts
  export interface ShotSpec {
    offsetX: number;
    /** this shot's own look (Lv4-8 green leaves around the capsule); falls back to WeaponSpec.look */
    look?: BulletLook;
  }
  ```
- `WeaponSpec.look` 주석을 `/** look of the main (center) shots; a ShotSpec.look overrides it per shot */`로 바꾼다(필드에 주석이 없으면 추가).
- `LINE_SPACING_PX` 아래에 상수를 추가한다.
  ```ts
  /** Lv4-8 leaf centers: inner pair, outer pair (px from the ship; the 16px leaves overlap a little, as in the design sheet) */
  export const LEAF_OFFSETS_PX = [11, 25] as const;
  ```
- `BOLT_BY_LEVEL`을 지우고 다음 표와 헬퍼로 바꾼다.
  ```ts
  /** Lv4-8: center capsule + 2 or 4 green leaves. Damage keeps volley power rising: 4.2, 5.1, 6, 7, 8. */
  const LEAF_STAGE: Record<number, { center: BulletLook; leaves: 2 | 4; damage: number }> = {
    4: { center: 'bolt4', leaves: 2, damage: 1.4 },
    5: { center: 'bolt4', leaves: 2, damage: 1.7 },
    6: { center: 'bolt5', leaves: 4, damage: 1.2 },
    7: { center: 'bolt6', leaves: 4, damage: 1.4 },
    8: { center: 'bolt7', leaves: 4, damage: 1.6 },
  };

  /** center capsule first, then leaves from the inside out (left, right) */
  function leafVolley(leaves: 2 | 4): ShotSpec[] {
    const shots: ShotSpec[] = [{ offsetX: 0 }];
    for (const d of LEAF_OFFSETS_PX.slice(0, leaves / 2)) shots.push({ offsetX: -d, look: 'leaf' }, { offsetX: d, look: 'leaf' });
    return shots;
  }
  ```
- `buildSpec`의 앞 두 줄을 바꾼다.
  ```ts
  if (lv <= 3) return { ...base, shots: lines(lv), look: 'bolt4', damage: 1, pierce: false };
  if (lv <= 8) {
    const e = LEAF_STAGE[lv];
    return { ...base, shots: leafVolley(e.leaves), look: e.center, damage: e.damage, pierce: false };
  }
  ```
- 결과(오프셋 순서는 위 헬퍼 그대로):

  | Lv | 샷 | 오프셋 | 피해 | 한 발 화력 |
  | --- | --- | --- | --- | --- |
  | 3 | 캡슐 3줄 | -10, 0, 10 | 1 | 3 |
  | 4 | 캡슐+잎 2 | 0, -11, 11 | 1.4 | 4.2 |
  | 5 | 캡슐+잎 2 | 0, -11, 11 | 1.7 | 5.1 |
  | 6 | bolt5+잎 4 | 0, -11, 11, -25, 25 | 1.2 | 6 |
  | 7 | bolt6+잎 4 | 같음 | 1.4 | 7 |
  | 8 | bolt7+잎 4 | 같음 | 1.6 | 8 |
- 발사 간격 식은 그대로다. 잎과 캡슐은 같은 `damage`를 쓴다.
- 이 순서로 내보내야 `GameScene`의 풀이 바닥났을 때(`return`) 가운데 캡슐이 먼저 나간다.

### I04. 발사 시 샷별 텍스처·판정·불꽃 색
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `BULLET_TEXTURES`, `BULLET_BODIES`, `SPARK_COLORS`, `fireWeapon` — 샷별 외형 적용; modify

#### Details
- `BULLET_TEXTURES`의 `bolt7` 다음에 `leaf: TextureKeys.Leaf,`를 추가한다. `Record<BulletLook, string>`이라 빠뜨리면 타입 오류가 난다.
- `BULLET_BODIES`의 `bolt7` 다음에 `leaf: { w: 12, h: 16 },`를 추가한다.
- `SPARK_COLORS`에 `COLORS.leaf`를 넣는다: `[COLORS.playerBullet, COLORS.pet, COLORS.beam, COLORS.leaf, ...]`.
  - 불꽃 emitter는 이 목록의 색마다 하나씩 만든다. 목록에 없는 색으로 `hitSpark`를 부르면 불꽃이 안 나오거나 오류가 난다.
- `fireWeapon`의 `for (const shot of spec.shots)` 루프 안을 샷별로 바꾼다.
  - 루프 밖의 `texture`/`color` 계산은 그대로 두고(가운데 샷 기본값), 루프 맨 앞에서 덮어쓴다.
    ```ts
    const look = shot.look ?? spec.look;
    const shotTexture = shot.look ? BULLET_TEXTURES[shot.look] : texture;
    const shotColor = shot.look === 'leaf' ? COLORS.leaf : color;
    ```
  - `bullet.setTexture(texture)` → `bullet.setTexture(shotTexture)`.
  - `const hb = BULLET_BODIES[spec.look];` → `const hb = BULLET_BODIES[look];`.
  - `ShotData`의 `color` → `shotColor`.
  - 판정 오프셋 `setOffset((bullet.width - hb.w) / 2, 2)`은 그대로다(잎 16×30에서 위쪽 가운데 12×16).
- 보라 발사 섬광(`isCrescentLook(spec.look)`) 블록은 건드리지 않는다. Lv4~8은 섬광이 없다(지금과 같음).

### I05. 단위 테스트
- Related Files:
  - `app/test/logic/weapon.test.ts` — 기대값 갱신 + 잎 테스트; modify

#### Details
- `'has the expected line count for every level'`의 배열을 바꾼다.
  ```ts
  [1, 2, 3, 3, 3, 5, 5, 5, 3, 3, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5]
  ```
- `'spaces straight lines 10px apart...'`에서 `expect(offsets(5)).toEqual([-20, -10, 0, 10, 20]);`를 `expect(offsets(3)).toEqual([-10, 0, 10]);`로 바꾼다. 합이 0인지 보는 루프는 그대로 통과한다(잎은 ±쌍).
- `it.each` look 표는 그대로 통과한다(Lv1 bolt4, Lv6~8 bolt5~7은 가운데 외형). 표에 `[4, 'bolt4']`, `[5, 'bolt4']`를 추가한다.
- 피해 표: `[5, 1]`을 `[5, 1.7]`로 바꾸고, `[3, 1]`, `[4, 1.4]`, `[7, 1.4]`를 추가한다.
- 새 테스트를 추가한다.
  ```ts
  it('puts green leaves around the center capsule at Lv4-8', () => {
    const leaves = (lv: number) => getWeaponSpec(lv).shots.filter((s) => s.look === 'leaf').map((s) => s.offsetX);
    expect(leaves(3)).toEqual([]);
    expect(leaves(4)).toEqual([-11, 11]);
    expect(leaves(5)).toEqual([-11, 11]);
    expect(leaves(6)).toEqual([-11, 11, -25, 25]);
    expect(leaves(8)).toEqual([-11, 11, -25, 25]);
    expect(leaves(9)).toEqual([]);
    expect(getWeaponSpec(6).shots[0]).toEqual({ offsetX: 0 }); // center capsule uses the spec look
  });
  ```
- `'never loses firepower when leveling up'`는 그대로 통과해야 한다(1, 2, 3, 4.2, 5.1, 6, 7, 8, 9 …).
- `test/config/crescent.test.ts`는 바뀌지 않는다(`isCrescentLook('leaf')`는 false).

### I06. e2e
- Related Files:
  - `app/e2e/weapon-powerups.mjs` — Lv4·Lv6 잎 확인; modify

#### Details
- 첫 루프의 레벨 목록과 기대값을 바꾼다.
  - `[1, 6, 9, 14, 21]` → `[1, 4, 6, 9, 14, 21]`.
  - expected 표에 `4: 3`을 추가한다.
- 루프 안 `st` 수집에 잎 수를 추가한다: `leaves: bs.filter((b) => b.texture.key === 'bullet-leaf').length`.
- `t.check` 바로 다음에 추가한다.
  ```js
  if (lv === 4 || lv === 6) t.check(`Lv${lv} has green leaf shots`, st.leaves > 0 && st.leaves % (lv === 4 ? 2 : 4) === 0, st);
  ```
- 첫 줄 주석의 `1/6/9/14/21`을 `1/4/6/9/14/21`로 바꾼다.
- 스크린샷 `weapon-powerups-lv4.png`, `-lv6.png`를 Read로 열어 잎이 캡슐 양옆에 초록으로 보이는지 육안으로 확인한다.

### I07. README
- Related Files:
  - `README.md` :: `## 게임 규칙` 의 `**무기**` 항목; modify

#### Details
- `캡슐 브레스 1~5줄(1~5) → 5줄 굵은 캡슐(6~8, 피해 1.2~1.6) →`를 다음으로 바꾼다.
  `캡슐 브레스 1~3줄(1~3) → 캡슐+초록 잎 2장(4~5, 피해 1.4·1.7) → 굵어지는 캡슐+잎 4장(6~8, 피해 1.2~1.6) →`

## Acceptance Criteria
- [ ] Lv4·5는 캡슐 1 + 잎 2, Lv6~8은 캡슐 1 + 잎 4를 쏜다. 잎은 초록이고 위로 직진한다.
- [ ] Lv1~3, Lv9 이후의 발수·외형·피해는 바뀌지 않는다.
- [ ] 레벨이 오를 때 한 발 화력이 줄지 않는다.
- [ ] `breath-leaf.png` 외의 스프라이트 png는 바뀌지 않고, `design-assets/`는 커밋되지 않는다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups effects` — PASS
  - "Lv1 shot count"는 알려진 간헐 실패다. 실패하면 한 번 다시 돌린다.
- Lv4·Lv6 스크린샷 육안 확인.

## Commit Message
```text
feat(weapon): green leaf shots around the capsule at Lv4-8

Plan: 2026-12-08-weapon-looks
Phase: P01-weapon-looks
Task: T01-leaf-stage

- breath-leaf.png cut from the odd-evolution sheet (brightness alpha, mirrored half)
- Lv4-5 capsule + 2 leaves (1.4/1.7), Lv6-8 thicker capsule + 4 leaves (1.2-1.6)
- ShotSpec.look lets one volley mix textures; leaf hitbox 12x16, green sparks
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
