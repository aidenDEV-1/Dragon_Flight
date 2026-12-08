# Task: T02 보라 브레스 좌우 폭 넓히기

## Status: done

## Goal
보라 브레스(Lv9~21, 그리고 Lv21 무기를 그대로 쓰는 Lv22~24 펫·궁극기 진화)의 줄 간격을 10px에서 16px로 넓힌다. 5줄 기준 폭이 ±20px에서 ±32px가 된다. 사용자는 "보라색 공격 스킬 너비를 재조정하자, 좌우 너비를 더 늘려야 할 것 같다"고 요청했다.

## Decision Summary
- [결정 D03](../../../decisions/2026-12-08-weapon-looks.md): 스프라이트 크기·피해·발수는 그대로 두고 간격만 넓힌다. 보라 발사 섬광 폭도 같은 간격으로 계산한다.
- 캡슐(Lv1~3)의 10px 간격과 광선 진화(±8px)는 바꾸지 않는다.

## Implementation

### I01. 무기 규칙
- Related Files:
  - `app/src/logic/weapon.ts` :: `lines`, `buildSpec`, new `CRESCENT_SPACING_PX`; modify

#### Details
- `LINE_SPACING_PX` 아래(T01의 `LEAF_OFFSETS_PX` 근처)에 추가한다.
  ```ts
  /** Lv9+ violet breath lines are spread wider than the capsules (5 lines: ±32px) */
  export const CRESCENT_SPACING_PX = 16;
  ```
- `lines`에 간격 인자를 추가한다.
  ```ts
  function lines(n: number, spacing: number = LINE_SPACING_PX): ShotSpec[] {
    return Array.from({ length: n }, (_, i) => ({ offsetX: (i - (n - 1) / 2) * spacing }));
  }
  ```
- `buildSpec`에서 Lv9 이후 `lines(...)` 호출 세 곳에 모두 `CRESCENT_SPACING_PX`를 넘긴다.
  - `lines(e.lines)` (Lv9~13) → `lines(e.lines, CRESCENT_SPACING_PX)`
  - `lines(5)` (Lv14~16) → `lines(5, CRESCENT_SPACING_PX)`
  - 마지막 return(Lv17~21)의 `lines(5)` → `lines(5, CRESCENT_SPACING_PX)`
- Lv1~3의 `lines(lv)`는 그대로 둔다(10px).
- `buildEvolvedSpec`은 고치지 않는다.
  - 펫·궁극기 진화는 `buildSpec(21)`을 쓰므로 자동으로 넓어진다.
  - 광선은 `[{ offsetX: -8 }, { offsetX: 8 }]` 그대로다.

### I02. 보라 발사 섬광 폭
- Related Files:
  - `app/src/logic/effects.ts` :: `muzzleFlashWidthPx`; modify
  - `app/src/scenes/GameScene.ts` :: `fireWeapon`; modify

#### Details
- `effects.ts`:
  ```ts
  /** Flash width that covers every line: (lines - 1) * spacing + baseWidthPx. */
  export function muzzleFlashWidthPx(lines: number, spacing: number = LINE_SPACING_PX): number {
    const n = Number.isFinite(lines) ? Math.max(1, Math.trunc(lines)) : 1;
    return (n - 1) * spacing + MUZZLE_FLASH.baseWidthPx;
  }
  ```
- `GameScene.fireWeapon`의 섬광 줄을 바꾼다. 섬광은 보라(`isCrescentLook`)일 때만 켜진다.
  - `muzzleFlashWidthPx(spec.shots.length)` → `muzzleFlashWidthPx(spec.shots.length, CRESCENT_SPACING_PX)`
  - `../logic/weapon` import에 `CRESCENT_SPACING_PX`를 추가한다.

### I03. 단위 테스트
- Related Files:
  - `app/test/logic/weapon.test.ts`; modify
  - `app/test/logic/effects.test.ts`; modify

#### Details
- `weapon.test.ts`:
  - 테스트 이름 `'spaces straight lines 10px apart, symmetric around the ship'`을 `'spaces capsules 10px and violet lines 16px apart, symmetric around the ship'`으로 바꾼다.
  - 그 안에 추가한다.
    ```ts
    expect(offsets(9)).toEqual([-16, 0, 16]);
    expect(offsets(11)).toEqual([-24, -8, 8, 24]);
    expect(offsets(13)).toEqual([-32, -16, 0, 16, 32]);
    expect(offsets(21)).toEqual([-32, -16, 0, 16, 32]);
    expect(getWeaponSpec(22, 'pet').shots.map((s) => s.offsetX)).toEqual([-32, -16, 0, 16, 32]);
    expect(getWeaponSpec(22, 'beam').shots.map((s) => s.offsetX)).toEqual([-8, 8]);
    ```
  - 기존 `offsets(3)`·`offsets(2)`·`offsets(1)` 기대값(10px)은 그대로다.
- `effects.test.ts`의 `'covers every line'`에 `expect(muzzleFlashWidthPx(5, 16)).toBe(86);`를 추가한다. 기존 기대값(22/32/62)은 기본 인자라 그대로다.

### I04. e2e
- Related Files:
  - `app/e2e/weapon-powerups.mjs`; modify

#### Details
- 첫 루프의 `st` 수집에 `spread`를 추가한다.
  ```js
  spread: bs.length ? Math.round(Math.max(...bs.map((b) => b.x)) - Math.min(...bs.map((b) => b.x))) : 0
  ```
  - 기체는 (240, 700)에 고정이라 여러 발이 섞여도 x 폭은 한 발과 같다.
- `t.check` 다음에 추가한다(T01에서 넣은 잎 check 다음).
  ```js
  if (lv === 14) t.check('Lv14 violet breath spans ±32px', st.spread >= 60 && st.spread <= 68, st);
  ```

### I05. README
- Related Files:
  - `README.md` :: `**무기**` 항목; modify

#### Details
- `관통 보라 브레스 3·3·4·4·5줄(9~13, ...)` 앞에 넣지 말고, 그 괄호 안 맨 앞에 `줄 간격 16px로 넓게, `를 넣는다.
  - 결과: `관통 보라 브레스 3·3·4·4·5줄(9~13, 줄 간격 16px로 넓게, 피해 3.0~3.4, ...)`

## Acceptance Criteria
- [ ] Lv9 이후 보라 줄이 16px 간격으로 퍼진다(5줄 폭 ±32px). 보라 발사 섬광이 바깥 줄까지 덮는다.
- [ ] 캡슐(Lv1~3)·잎(Lv4~8)·광선 진화의 위치, 그리고 모든 레벨의 피해·발수는 바뀌지 않는다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups effects` — PASS
- `effects.mjs`의 보라 섬광 폭 기대값(42→54, 62→86px)도 함께 갱신했다(의도한 변경).
- `weapon-powerups-lv14.png`, `-lv21.png`를 열어 보라 줄 사이에 틈이 보이는지 육안으로 확인한다.
  - Lv21은 펫(기체 왼쪽 24px)이 바깥 줄과 겹쳐 보일 수 있다. 보고만 한다.

## Commit Message
```text
feat(weapon): spread the violet breath lines wider (10 -> 16px)

Plan: 2026-12-08-weapon-looks
Phase: P01-weapon-looks
Task: T02-wider-crescent

- Lv9+ lines 16px apart (5 lines: ±32px); capsules and beams unchanged
- muzzle flash width follows the violet spacing
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 51babee
