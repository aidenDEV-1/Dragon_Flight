# Task: T04 보라 브레스 5줄(Lv13)부터 공격 속도 증가

## Status: done

## Goal
관통 보라 브레스가 5줄이 되는 **Lv13부터** 발사 간격을 ×0.85로 줄인다(약 18% 빠르게). 사용자 요청: "보라색 5발 나올 때부터 공격속도 좀 증가".

| Lv | 현재(ms) | 변경(ms) |
| :--- | :--- | :--- |
| 12 | 190 | 190 (그대로) |
| 13 | 184 | 156 |
| 14 | 179 | 152 |
| 16 | 168 | 142 |
| 21 | 140 | 119 |
| 22~24(진화) | 140 | 119 |
| 21 연사(×0.6) | 84 | 71 |

## Decision Summary
- **D07([결정 문서](../../../decisions/2026-12-07-early-ease.md)):** Lv13 이상에서 ×0.85를 곱한다. 계수는 상수로 남겨 나중에 조정하기 쉽게 한다.
- Lv22~24 진화(`buildEvolvedSpec`)는 `buildSpec(21)`을 바탕으로 하므로 자동으로 119ms가 된다. 광선 진화도 포함된다.
- 만렙 연사 `RAPID_FIRE_INTERVAL_FACTOR`(0.6)는 그대로 곱한다.
- 펫 발사(1초마다, `PET`)와 탄 피해·속도·줄 수는 그대로다.

## Implementation

### I01. 발사 간격
- Related Files:
  - `app/src/logic/weapon.ts` :: `FAST_FIRE_LEVEL`·`FAST_FIRE_INTERVAL_FACTOR`(new), `buildSpec`; modify
#### Details
- `PET_START_LEVEL` 선언 아래에 추가한다.
  ```ts
  /** from the 5-line piercing breath (Lv13) on, shots come faster */
  export const FAST_FIRE_LEVEL = 13;
  export const FAST_FIRE_INTERVAL_FACTOR = 0.85;
  ```
- `buildSpec`의 첫 줄을 바꾼다.
  - 현재: `const intervalMs = Math.round(250 - ((lv - 1) * 110) / 20);`
  - 변경:
    ```ts
    const factor = lv >= FAST_FIRE_LEVEL ? FAST_FIRE_INTERVAL_FACTOR : 1;
    const intervalMs = Math.round((250 - ((lv - 1) * 110) / 20) * factor);
    ```
  - 반올림은 곱한 뒤 한 번만 한다(Lv13: 184 × 0.85 = 156.4 → 156).
- `fireIntervalMs`·`GameScene`(442행 `fireIntervalMs(this.run.powerLevel, ...)`)는 고치지 않는다. spec의 `intervalMs`를 그대로 읽는다.
- 탄 풀은 충분하다: `PLAYER_BULLET_POOL = 300`(GameScene 63행).
  - Lv21 연사(71ms)에서도 5줄 × 초당 14회 × 화면 체류 약 1.3초 ≈ 90발이고, 펫 탄을 더해도 300보다 훨씬 적다. 고치지 않는다.

### I02. 테스트 · 문서
- Related Files:
  - `app/test/logic/weapon.test.ts`; modify
    - import에 `FAST_FIRE_INTERVAL_FACTOR, FAST_FIRE_LEVEL` 추가
    - `it('shortens the interval from 250ms to 140ms'` → 이름 `'shortens the interval from 250ms to 119ms (x0.85 from Lv13)'`, `getWeaponSpec(21).intervalMs` 기대값 `140` → `119`. 단조 감소 반복문은 그대로 둔다(Lv12 190 → Lv13 156이라 성립).
    - 같은 `it`에 추가한다: `expect(getWeaponSpec(12).intervalMs).toBe(190);`, `expect(getWeaponSpec(13).intervalMs).toBe(156);`, `expect(FAST_FIRE_LEVEL).toBe(13);`, `expect(FAST_FIRE_INTERVAL_FACTOR).toBe(0.85);`
    - `'speeds up while rapid fire is active'`: `fireIntervalMs(21, false)` `140` → `119`, `fireIntervalMs(21, true)` `84` → `71`
    - `'ult keeps the Lv21 weapon'`: `expect(a.intervalMs).toBe(140);` → `toBe(119)`
    - `grep -n "140\|84" app/test/logic/weapon.test.ts`로 남은 옛 값이 없는지 확인한다.
  - `app/e2e/*.mjs`: `grep -rn "intervalMs\|140\b" app/e2e`로 발사 간격을 기대하는 체크가 있는지 확인한다(현재 없음). weapon-powerups의 "Lv1 shot count" 같은 체크는 Lv1이라 영향이 없다.
  - `README.md` :: `## 게임 규칙`의 무기 줄; modify
    - `관통 보라 브레스 3·3·4·4·5줄(9~13, 피해 3.0~3.4)` → `관통 보라 브레스 3·3·4·4·5줄(9~13, 피해 3.0~3.4, 5줄이 되는 Lv13부터 발사 속도 약 18% 증가)`

## Acceptance Criteria
- [ ] Lv12까지 발사 간격은 그대로고, Lv13부터 ×0.85(Lv13 156ms, Lv21·진화 119ms)다.
- [ ] 만렙 연사는 그 간격에 다시 ×0.6이다.
- [ ] 탄 풀이 모자라 탄이 빠지는 일이 없다(FPS ≥ 55).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`, FPS ≥ 55
  - 이 전체 실행이 T03 전체 e2e도 겸한다. T03에서 이미 전체를 돌렸다면 `weapon-powerups effects ultimate boss-gunship`만 돌려도 된다.

## Commit Message
```text
feat(weapon): faster fire from the 5-line piercing breath (Lv13)

Plan: 2026-12-07-early-ease
Phase: P01-early-ease
Task: T04-lv13-fire-rate

- fire interval x0.85 from Lv13 (156ms) to Lv21 and the evolutions (119ms); rapid fire still x0.6 on top
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
