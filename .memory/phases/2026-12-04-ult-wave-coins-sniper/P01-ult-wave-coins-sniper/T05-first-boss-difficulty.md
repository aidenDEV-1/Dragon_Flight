# Task: T05 1차 보스전 난이도: 서서히 올라 고정, 처치 후 상승

## Status: done

## Goal
1차 보스(주기 0의 포격함)가 살아 있는 동안 졸개 압박이 75초의 1.0에서 110초(방어형 해금 시점)의 **2.4까지 서서히** 오르고, 그 뒤에는 **보스를 잡을 때까지 2.4에 고정**되게 한다. 그동안 졸개는 일반형·돌진형만 나오고, 방어형·지뢰·저격형은 보스를 잡은 뒤부터 나온다.

지금은 110초가 되면 압박이 2.4로 뛰고 방어형·지뢰가 풀리며 3.8까지 오른다. 그래서 1차 보스를 오래 못 잡으면 점점 버티기 어려워진다.

전체 e2e 통합 검증은 T06에서 한다.

## Decision Summary
- D07(사용자 선택: "서서히 오르다 고정", "1차 보스만"):
  - `cycle === 0 && bossAlive && inCycleMs ≥ 75s`: 압박 = 1.0 + (2.4 − 1.0) × clamp((inCycleMs − 75s) / 35s, 0, 1)
  - 졸개 종류 = `['normal', 'charger']`
- **처치 후:** 기존 규칙 그대로다.
  - 180초 전에 잡으면 주기 0 곡선의 현재 값으로 바로 돌아간다. 예: 150초에 잡으면 3.0, 방어형·지뢰 즉시 해금.
  - 180초 뒤에 잡으면 주기 1이 0초부터 시작한다(0.4 + 3.4 = 3.8).
- **2차 보스 이후(cycle ≥ 1):** 지금 규칙(75~110초 완화 → 곡선 복귀 → 180초 고정)을 그대로 둔다.
- 주기 시계 정지 규칙(`advanceCycleClock`)은 바꾸지 않는다. 1차 보스가 180초를 넘겨 살아 있어도 압박은 2.4에 고정된다(기존 3.8에서 바뀜).

## Implementation

### I01. 난이도 규칙
- Related Files:
  - `app/src/logic/difficulty.ts` :: `FIRST_BOSS_CAP_PRESSURE`(신규), `isFirstBossFight`(신규), `firstBossPressure`(신규), `getPressure`, `unlockedKinds`; modify
#### Details
- `BOSS_FIGHT_PRESSURE` 선언 다음에 추가한다. `curvePressure`는 function 선언이라 호이스팅되고, 참조하는 `CURVE_POINTS`는 파일 맨 위에서 이미 초기화되므로 여기서 호출해도 안전하다.
  ```ts
  /** First boss only: pressure ramps from BOSS_FIGHT_PRESSURE to the curve value at the defender unlock (110s), then holds until the boss dies. */
  export const FIRST_BOSS_CAP_PRESSURE = curvePressure(BOSS_GRACE_END_IN_CYCLE_MS / 1000); // 2.4
  ```
- `inBossGrace` 아래에 추가한다.
  ```ts
  /** The cycle-0 boss is alive (from its spawn mark on, even past the cycle end while the clock holds). */
  function isFirstBossFight(ct: CycleTime, ctx: DifficultyContext): boolean {
    return ct.cycle === 0 && ctx.bossAlive && ct.inCycleMs >= BOSS_SPAWN_IN_CYCLE_MS;
  }

  export function firstBossPressure(inCycleMs: number): number {
    const span = BOSS_GRACE_END_IN_CYCLE_MS - BOSS_SPAWN_IN_CYCLE_MS;
    const t = Math.min(1, Math.max(0, (inCycleMs - BOSS_SPAWN_IN_CYCLE_MS) / span));
    return BOSS_FIGHT_PRESSURE + (FIRST_BOSS_CAP_PRESSURE - BOSS_FIGHT_PRESSURE) * t;
  }
  ```
- `getPressure`: 현재 본문은 다음과 같다.
  ```ts
  const { cycle, inCycleMs } = ct;
  const bonus = CYCLE_PRESSURE_STEP * cycle;
  if (inBossGrace(inCycleMs, ctx)) return BOSS_FIGHT_PRESSURE + bonus;
  return curvePressure(inCycleMs / 1000) + bonus;
  ```
  `const bonus` 다음 줄에 추가한다. 주기 0이라 bonus는 0이다.
  ```ts
  if (isFirstBossFight(ct, ctx)) return firstBossPressure(inCycleMs);
  ```
- `unlockedKinds`: 마지막 필터 줄은 다음과 같다.
  ```ts
  if (inBossGrace(inCycleMs, ctx)) kinds = kinds.filter((kind) => kind === 'normal' || kind === 'charger');
  ```
  조건을 다음으로 바꾼다.
  ```ts
  // During a boss grace window — and for the whole first boss fight — minions are limited to the simple kinds.
  if (inBossGrace(inCycleMs, ctx) || isFirstBossFight(ct, ctx)) kinds = kinds.filter((kind) => kind === 'normal' || kind === 'charger');
  ```
- 파일 상단 `CycleClock` 주석의 "the clock holds at the end (pressure stays at the cycle's end value)"는 주기 1부터의 동작이다. 주석 끝에 ` (cycle 0: the first-boss cap applies instead)`를 덧붙인다.

### I02. 단위 테스트
- Related Files:
  - `app/test/logic/difficulty.test.ts`; modify
#### Details
- `it('holds 1.0 while a boss is alive between 75s and 110s', ...)`를 다음 두 케이스로 교체한다. import에 `FIRST_BOSS_CAP_PRESSURE`, `firstBossPressure`를 추가한다.
  ```ts
  it('ramps the first boss fight from 1.0 to 2.4 by 110s, then holds until the boss dies', () => {
    expect(FIRST_BOSS_CAP_PRESSURE).toBeCloseTo(curvePressure(110), 6);
    expect(curvePressure(110)).toBeCloseTo(2.4, 6);
    expect(getPressure(toCycleTime(75_000), boss)).toBeCloseTo(1.0, 6);
    expect(getPressure(toCycleTime(92_500), boss)).toBeCloseTo(1.7, 6);
    expect(getPressure(toCycleTime(110_000), boss)).toBeCloseTo(2.4, 6);
    expect(getPressure(toCycleTime(150_000), boss)).toBeCloseTo(2.4, 6);
    expect(getPressure(toCycleTime(150_000), noBoss)).toBeCloseTo(3.0, 6); // killed: the curve resumes
    expect(firstBossPressure(0)).toBeCloseTo(1.0, 6);
    expect(firstBossPressure(999_999)).toBeCloseTo(2.4, 6);
  });

  it('keeps the old grace window for later bosses', () => {
    expect(getPressure({ cycle: 1, inCycleMs: 100_000 }, boss)).toBeCloseTo(1.0 + 3.4, 6);
    expect(getPressure({ cycle: 1, inCycleMs: 150_000 }, boss)).toBeCloseTo(3.0 + 3.4, 6);
  });
  ```
  - `toCycleTime`은 이 파일의 기존 헬퍼다(ms → cycle/inCycle). cycle 1을 직접 넘길 때는 객체 리터럴을 쓴다.
- `adds +3.4 per cycle`의 `getPressure(toCycleTime(255_000), boss)`는 주기 1의 75초(유예)라 4.4로 그대로다.
- `unlockedKinds` 표:
  - `[115_000, true, ['normal', 'charger', 'sniper', 'defender']]` → `[115_000, true, ['normal', 'charger']]`
  - 추가: `[125_000, true, ['normal', 'charger']]`
  - 추가: `[295_000, true, ['normal', 'charger', 'sniper', 'defender', 'mine']]`(주기 1의 115초, 유예 끝)
- `cycle clock` → `holds at the cycle end while a boss is alive`: `expect(getPressure(cycleTimeOf(held, 200_000), { bossAlive: true })).toBeCloseTo(3.8, 6);` → `toBeCloseTo(2.4, 6)`. 주석으로 `// first boss: capped at 2.4 even while the clock holds`를 추가한다.
  - 같은 describe에 주기 1 고정 케이스를 추가한다.
    ```ts
    it('holds a later boss at its cycle end value', () => {
      const held1 = advanceCycleClock({ cycle: 1, startMs: 180_000 }, 400_000, true);
      expect(getPressure(cycleTimeOf(held1, 400_000), { bossAlive: true })).toBeCloseTo(3.8 + 3.4, 6);
    });
    ```

### I03. e2e
- Related Files:
  - `app/e2e/boss-gunship.mjs`; modify (8~17행 부근)
    - `elapsedMs = 100000` 체크: `t.check('boss grace: pressure 1.0', Math.abs(p1.p - 1.0) < 0.01, p1);` → `t.check('first boss: pressure ramps (2.0 at 100s), simple minions only', Math.abs(p1.p - 2.0) < 0.02 && p1.kinds.every((k) => k === 'normal' || k === 'charger'), p1);`
      - 100초는 1.0 + 1.4 × 25/35 = 2.0이다.
    - `elapsedMs = 112000` 체크: `t.check('after 110s with boss: curve value', Math.abs(p2 - 2.4667) < 0.05, p2);` → `t.check('first boss past 110s: held at 2.4', Math.abs(p2 - 2.4) < 0.02, p2);`
    - 1행 주석의 `grace pressure` → `first-boss pressure ramp`
  - `app/e2e/boss-cycle.mjs`; modify (22행)
    - `t.check('boss alive past 180s: clock holds at the cycle end (pressure 3.8), same boss', ... Math.abs(held.p - 3.8) < 0.01 ...` → 이름은 `'first boss alive past 180s: clock holds, pressure stays at the 2.4 cap, same boss'`, 조건은 `Math.abs(held.p - 2.4) < 0.01`. 나머지 조건(cycle 0, inCycleMs 180000, boss 'A')은 유지한다.
    - 27~28행 `late kill starts cycle 1`의 `restarted.p ≈ 3.8`은 주기 1의 0초(0.4 + 3.4)라 그대로다.
  - `app/e2e/combat.mjs`, `app/e2e/mines.mjs`, `app/e2e/enemies.mjs`: 125초 지뢰, 100초 방어형 체크는 `setTime(t, ms)`(prevMs = ms, 75초를 넘지 않음)로 보스 없이 진행한다. 그래서 영향이 없어야 한다. 실패하면 그 시점에 `s.boss`가 살아 있는지 확인한다.
  - 1차 보스 처치 후 해금을 보는 체크를 `boss-gunship.mjs`의 보스 처치(+5000 보상) 체크 다음에 추가한다. 처치 시각(inCycle)이 110초보다 뒤라면 방어형이 풀린다. 그 시점의 `s.diff.pressure`가 `curvePressure(inCycle)` 값(2.4 초과)인지 확인한다.
    ```js
    const afterKill = await t.game((s) => ({ p: s.diff.pressure, inCycle: s.prevCycleTime.inCycleMs, boss: s.boss }));
    t.check('after the first boss dies the curve resumes', afterKill.boss === null && (afterKill.inCycle < 110000 || afterKill.p > 2.4), afterKill);
    ```
    - 처치 시각이 110초 전이면 곡선 값이 2.4 이하일 수 있으므로 조건부로 둔다. 정확한 위치와 변수명은 실행자가 파일을 읽고 맞춘다.
- `README.md`; modify
  - 47행 `75초에 보스 등장(보스가 살아 있으면 110초까지 잡몹 압박 완화)` → `75초에 보스 등장. 1차 보스가 살아 있는 동안 잡몹 압박은 110초까지 서서히 오른 뒤 그 값에서 멈추고 일반형·돌진형만 나오며, 처치하면 다시 오릅니다(2차 보스부터는 110초까지 압박 완화)`
  - 54행 `보스가 주기 끝(180초)까지 살아 있으면 난이도는 그 주기의 끝 값에서 멈추고` → `2차 보스부터는 주기 끝(180초)까지 살아 있으면 난이도가 그 주기의 끝 값에서 멈추고`

## Acceptance Criteria
- [ ] 1차 보스전 압박: 75초 1.0 → 100초 2.0 → 110초 이후 2.4 고정(180초를 넘겨도 2.4).
- [ ] 1차 보스가 살아 있는 동안 방어형·지뢰·저격형이 나오지 않는다. 처치 후 곡선과 해금이 즉시 돌아온다.
- [ ] 2차 보스 이후 규칙은 그대로다(주기 1 유예 1.0 + 3.4, 이후 곡선, 180초 고정).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs boss-gunship boss-cycle enemies mines combat` — PASS

## Commit Message
```text
feat(difficulty): ramp the first boss fight to the 110s level and hold it until the kill

Plan: 2026-12-04-ult-wave-coins-sniper
Phase: P01-ult-wave-coins-sniper
Task: T05-first-boss-difficulty

- cycle-0 boss alive: pressure 1.0 -> 2.4 over 75-110s, then held; minions stay normal/charger
- killing the boss resumes the curve and unlocks; later bosses keep the old grace rule
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 85e3623
