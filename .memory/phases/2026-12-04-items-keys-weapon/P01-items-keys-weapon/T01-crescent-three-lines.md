# Task: T01 부채꼴 3발 시작 · Lv10/12 강화

## Status: done

## Goal
초승달 단계에 들어설 때(Lv9) 1발로 줄어들지 않고 3발부터 시작하게 한다. 줄 수는 Lv9~13에서 3·3·4·4·5줄이다.

줄이 늘지 않는 Lv10·12에서는 피해(3.0 → 3.2 → 3.4)와 색(연주황 → amber → orange)이 올라, 레벨업마다 강해진 게 보이게 한다.

## Decision Summary
- D01 표:
  - Lv9: 3줄, 3.0, `crescent` `#ffb74d`
  - Lv10: 3줄, 3.2, `crescentAmber` `#ffa726`
  - Lv11: 4줄, 3.2, amber
  - Lv12: 4줄, 3.4, `crescentOrange` `#ff9800`
  - Lv13: 5줄, 3.4, orange
- Lv14~21, 관통, 연사 간격, `LINE_SPACING_PX = 10`은 바꾸지 않는다.
- 외형 구조는 2026-12-04-crescent-visual을 따른다: `app/src/config/crescent.ts`의 `CRESCENT_STYLES`가 단일 출처이고, BootScene이 style마다 텍스처를 굽는다. 히트 스파크 emitter 색(`SPARK_COLORS`)과 발사 섬광 tint는 `CRESCENT_STYLES`에서 자동으로 따라온다.

## Implementation

### I01. 무기 규칙
- Related Files:
  - `app/src/logic/weapon.ts` :: `BulletLook`, `buildSpec`, `CRESCENT_EARLY`(신규); modify
#### Details
- `BulletLook`에 `'crescentAmber' | 'crescentOrange'`를 추가한다.
  ```ts
  export type BulletLook = 'bolt4' | 'bolt5' | 'bolt6' | 'bolt7' | 'crescent' | 'crescentAmber' | 'crescentOrange' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno';
  ```
- `CRESCENT_BY_LEVEL` 위에 다음 표를 추가한다.
  ```ts
  /** Lv9-13: start at 3 lines; levels that add no line raise damage and deepen the color instead */
  const CRESCENT_EARLY: Record<number, { lines: number; look: BulletLook; damage: number }> = {
    9: { lines: 3, look: 'crescent', damage: 3.0 },
    10: { lines: 3, look: 'crescentAmber', damage: 3.2 },
    11: { lines: 4, look: 'crescentAmber', damage: 3.2 },
    12: { lines: 4, look: 'crescentOrange', damage: 3.4 },
    13: { lines: 5, look: 'crescentOrange', damage: 3.4 },
  };
  ```
- `buildSpec`의 Lv9~13 분기를 교체한다. 기존 코드는 `if (lv <= 13) return { ...base, shots: lines(lv - 8), look: 'crescent', damage: 3, pierce: true };`이다.
  ```ts
  if (lv <= 13) {
    const e = CRESCENT_EARLY[lv];
    return { ...base, shots: lines(e.lines), look: e.look, damage: e.damage, pierce: true };
  }
  ```

### I02. 외형 (색 2단계 추가)
- Related Files:
  - `app/src/config/crescent.ts` :: `CrescentLook`, `CRESCENT_STYLES`; modify
  - `app/src/config/keys.ts` :: `TextureKeys`; modify
    - `Crescent: 'bullet-crescent'` 다음 줄에 `CrescentAmber: 'bullet-crescent-amber'`, `CrescentOrange: 'bullet-crescent-orange'`를 추가한다.
    - 반드시 `bullet-crescent` 접두사를 유지한다. e2e `weapon-powerups`가 `startsWith('bullet-crescent')`로 판정하기 때문이다.
  - `app/src/scenes/BootScene.ts` :: `TEXTURES`; modify
  - `app/src/scenes/GameScene.ts` :: `BULLET_TEXTURES`; modify
#### Details
- `CrescentLook`:
  ```ts
  export type CrescentLook = Extract<BulletLook, 'crescent' | 'crescentAmber' | 'crescentOrange' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno'>;
  ```
- `CRESCENT_STYLES`의 `crescent` 항목을 교체하고 두 항목을 추가한다. 순서는 레벨순이다.
  ```ts
  crescent: { color: 0xffb74d, glow: [[6, 0.15]], rim: { width: 1.2, alpha: 0.75 } }, // Lv9
  crescentAmber: { color: 0xffa726, glow: [[6, 0.2]], rim: { width: 1.2, alpha: 0.75 } }, // Lv10-11
  crescentOrange: { color: 0xff9800, glow: [[6, 0.2], [3, 0.3]], rim: { width: 1.2, alpha: 0.75 } }, // Lv12-13
  crescentEmber: ... (그대로, Lv14)
  ```
  - glow 최대 lineWidth/2 ≤ pad(5) 조건을 지킨다. `crescent.test.ts`가 검사한다.
- BootScene `TEXTURES`의 crescent 줄 묶음에 다음을 추가한다(`Crescent` 다음):
  ```ts
  crescentTexture(TextureKeys.CrescentAmber, CRESCENT_STYLES.crescentAmber),
  crescentTexture(TextureKeys.CrescentOrange, CRESCENT_STYLES.crescentOrange),
  ```
- GameScene `BULLET_TEXTURES`(Record<BulletLook, string>라 누락 시 타입 에러)에 `crescentAmber: TextureKeys.CrescentAmber, crescentOrange: TextureKeys.CrescentOrange,`를 추가한다.
- `SPARK_COLORS`는 `Object.values(CRESCENT_STYLES)`에서 만들어지므로 수정할 필요가 없다. emitter는 6개에서 8개로 늘어난다.

### I03. 테스트 · e2e · 문서
- Related Files:
  - `app/test/logic/weapon.test.ts`; modify
    - 줄 수 배열 → `[1, 2, 3, 4, 5, 5, 5, 5, 3, 3, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5]`
    - look 표: `[9,'crescent']`, `[10,'crescentAmber']`, `[11,'crescentAmber']`, `[12,'crescentOrange']`, `[13,'crescentOrange']`. 기존 `[13,'crescent']`는 삭제한다.
    - 피해 표: `[9, 3]`, `[10, 3.2]`, `[11, 3.2]`, `[12, 3.4]`, `[13, 3.4]`를 추가한다.
    - 새 케이스 `'never loses firepower when leveling up'`: Lv1~21에서 `shots.length * damage`가 직전 레벨 이상이다.
  - `app/test/config/crescent.test.ts`; modify — `'uses a different color for each level band'`의 기대값 `4` → `6`.
  - `app/e2e/weapon-powerups.mjs`; modify — `const expected = { 1: 1, 6: 5, 9: 1, 14: 5, 21: 5 }[lv];`에서 `9: 1` → `9: 3`.
  - `app/e2e/effects.mjs`; modify
    - 외형 루프 배열에 `[10, 'bullet-crescent-amber']`, `[12, 'bullet-crescent-orange']`를 추가한다(`[9, ...]` 다음).
    - 섬광 체크 `Lv9 muzzle flash`:
      - Lv9가 3줄이므로 폭은 `f9.w === 42`(= (3-1)×10 + 22)다.
      - tint는 `0xffb74d`다.
      - 체크 이름은 `'Lv9 muzzle flash: light orange, 3 lines (42px), in front of the ship'`다.
    - 스파크 체크: `sparkOnHit(9, 0xff9800)` → `sparkOnHit(9, 0xffb74d)`
  - `README.md` :: `## 게임 규칙` 무기 줄; modify
    - `관통 주황 초승달 탄 1~5줄(9~13, 피해 3.0)` → `관통 주황 초승달 탄 3·3·4·4·5줄(9~13, 피해 3.0~3.4, Lv10·12에서 색이 진해짐)`

## Acceptance Criteria
- [ ] Lv8 → Lv9에서 탄이 5줄 → 3줄 초승달이 된다(1줄이 아니다).
- [ ] Lv9~13의 줄 수, 피해, 텍스처 키가 D01 표와 같다.
- [ ] 레벨이 오를 때 총화력(줄×피해)이 줄지 않는다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups effects sniper` — PASS

## Commit Message
```text
feat(weapon): start crescents at three lines and deepen their color at Lv10 and Lv12

Plan: 2026-12-04-items-keys-weapon
Phase: P01-items-keys-weapon
Task: T01-crescent-three-lines

- Lv9-13 fire 3/3/4/4/5 lines at 3.0/3.2/3.2/3.4/3.4 damage
- new crescentAmber/crescentOrange looks; firepower never drops on level up
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
