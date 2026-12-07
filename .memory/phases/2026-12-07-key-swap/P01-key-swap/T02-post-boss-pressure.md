# Task: T02 보스 사이 난이도: 2초 숨 고르기 → 3.8~4.3, 2차 보스전 4.0, 이후 +0.5

## Status: done

## Goal
1차 보스를 잡은 뒤의 난이도(pressure)를 사용자가 정한 스케줄로 바꾼다. 지금은 처치 3초 뒤 3.0으로 뛰고, 40초에 4.7까지 오르며, 스폰 간격이 최저(183ms)까지 줄어 너무 빡빡하다.

| 구간(처치 시각 기준) | 현재 | 변경 |
| :--- | :--- | :--- |
| 숨 고르기 | 0~3초 1.0 | **0~2초 1.0** |
| 그 뒤 ~ 다음 보스(40초) | 3.0(~13초) → 3.8(~23초) → 4.7(40초) | **3.8 → 4.3 일정하게 상승**(2~40초), 이후 4.3 유지 |
| 2차 보스전 | 4.2 | **4.0** |
| 보스 하나마다 더하는 값(숨 고르기 제외) | +0.8 | **+0.5** |

- 2차 처치 후: 4.3 → 4.8, 3차 보스전 4.5
- 3차 처치 후: 4.8 → 5.3, 4차 보스전 5.0
- 1차 보스 전, 1차 보스전 규칙(곡선, 1.0 → 2.4 후 유지)은 그대로다.

## Decision Summary
- **D02~D04([결정 문서](../../../decisions/2026-12-07-key-swap.md)):** 위 표대로 한다.
- 함수 이름(`postBossPressure`, `bossFightPressure`)과 시그니처는 그대로 둔다. 호출부(`getPressure`)도 고치지 않는다.
- 결과 수치(스폰 간격 = `round(max(220, 1300 − 230p) × 480/576)`):
  - 3.8 → 355ms, 4.0 → 317ms, 4.3 → 259ms, 4.5 → 221ms, 4.8 이상 → 183ms(하한)
- 강화 방어형(본체 2발, 방어막이 깨지면 바로 5갈래 반격) 기준 4.0은 1~2차 사이 21초쯤부터 넘는다. 2차 보스전(4.0)에서도 강화형이 나온다. 이 기준은 바꾸지 않는다.

## Implementation

### I01. 스케줄
- Related Files:
  - `app/src/logic/difficulty.ts` :: `POST_BOSS`, `postBossPressure`, `bossFightPressure`; modify
#### Details
- 현재 `POST_BOSS`(41~52행)와 `postBossPressure`·`bossFightPressure`를 아래로 통째로 바꾼다.
  ```ts
  /**
   * Between bosses after the first kill, by time since the kill: a short breather, then a steady climb
   * until the next boss (NEXT_BOSS_DELAY_MS later). Each boss beyond the first adds perBoss (breather excluded).
   */
  export const POST_BOSS = {
    breatherMs: 2000,
    breather: 1.0,
    /** pressure right after the breather (1st → 2nd boss) */
    rampFrom: 3.8,
    /** reached when the next boss is due (40s after the kill); held if the boss is late */
    rampTo: 4.3,
    rampUntilMs: 40000,
    /** 2nd boss fight (flat) */
    bossFight: 4.0,
    perBoss: 0.5,
  } as const;

  /** Pressure between bosses once the first boss is dead, by time since the last kill. */
  export function postBossPressure(sinceKillMs: number, bossesDefeated: number): number {
    const bonus = POST_BOSS.perBoss * Math.max(0, bossesDefeated - 1);
    const t = Number.isNaN(sinceKillMs) ? 0 : Math.max(0, sinceKillMs); // Infinity (no kill time) = fully ramped
    if (t < POST_BOSS.breatherMs) return POST_BOSS.breather;
    const k = Math.min(1, (t - POST_BOSS.breatherMs) / (POST_BOSS.rampUntilMs - POST_BOSS.breatherMs));
    return POST_BOSS.rampFrom + (POST_BOSS.rampTo - POST_BOSS.rampFrom) * k + bonus;
  }

  /** Pressure while the 2nd, 3rd, … boss is alive (flat): 4.0, 4.5, 5.0, … */
  export function bossFightPressure(bossesDefeated: number): number {
    return POST_BOSS.bossFight + POST_BOSS.perBoss * Math.max(0, bossesDefeated - 1);
  }
  ```
  - `Infinity`는 `(Infinity − 2000) / 38000 = Infinity` → `min(1, …) = 1`이라 4.3(+보너스)이 된다.
  - `rampUntilMs`(40000)는 `NEXT_BOSS_DELAY_MS`와 같은 값이다. 서로 다른 상수지만 지금은 숫자만 같으면 된다(파일 안에서 `NEXT_BOSS_DELAY_MS`가 `POST_BOSS`보다 뒤에 선언돼 있어 직접 참조하지 않는다).
- 사용처를 확인한다: `grep -rn "POST_BOSS\.\(step1\|step2\|step1UntilMs\|step2UntilMs\)" app/src app/test app/e2e`. 사라진 필드를 쓰는 곳이 없어야 한다(현재 `difficulty.ts` 안뿐이다).

### I02. 단위 테스트
- Related Files:
  - `app/test/logic/difficulty.test.ts` :: `describe('post-boss pressure (after the first kill)')`(203행~); modify
#### Details
- `it.each` 표를 바꾼다.
  ```ts
  it.each<[number, number]>([
    [0, 1.0],
    [1999, 1.0],
    [2000, 3.8],
    [21000, 4.05],
    [40000, 4.3],
    [60000, 4.3],
  ])('%dms after the 1st kill → %d', (ms, p) => {
    expect(postBossPressure(ms, 1)).toBeCloseTo(p, 6);
  });
  ```
- `'adds 0.8 per later boss, but not to the breather'` → 이름 `'adds 0.5 per later boss, but not to the breather'`
  ```ts
  expect(postBossPressure(2000, 2)).toBeCloseTo(4.3, 6);
  expect(postBossPressure(40000, 2)).toBeCloseTo(4.8, 6);
  expect(postBossPressure(1000, 3)).toBe(1.0);
  expect(postBossPressure(Infinity, 1)).toBeCloseTo(4.3, 6);
  ```
- `'holds boss fights at 4.2 (+0.8 per later boss)'` → 이름 `'holds the 2nd boss fight at 4.0 (+0.5 per later boss)'`
  ```ts
  expect(bossFightPressure(1)).toBeCloseTo(4.0, 6);
  expect(bossFightPressure(2)).toBeCloseTo(4.5, 6);
  expect(bossFightPressure(3)).toBeCloseTo(5.0, 6);
  ```
- `'overrides the cycle curve once a boss is dead'`:
  - `sinceBossKillMs: 15_000` 기대 `3.8` → `sinceBossKillMs: 21_000`, 기대 `4.05`
  - `bossAlive: true, bossesDefeated: 1` 기대 `4.2` → `4.0`
  - 세 번째 줄(`bossesDefeated: 0` → 곡선)은 그대로 둔다.
- `grep -n "4\.2\|4\.7\|0\.8" app/test/logic/difficulty.test.ts`로 post-boss와 관련된 옛 값이 남았는지 확인한다. 곡선 값(`CURVE_POINTS` 등)은 건드리지 않는다.

### I03. e2e
- Related Files:
  - `app/e2e/boss-cycle.mjs`; modify
    - 1행 주석은 그대로 둔다.
    - 17행 체크 이름 `'after a kill: 3s breather at pressure 1.0'` → `'after a kill: 2s breather at pressure 1.0'`. 조건은 그대로다(처치 100ms 뒤에 읽는다).
    - 18행 주석 `// 5s after the kill: 3.0 (shift the kill time instead of waiting)` → `// 21s after the kill: 4.05 (shift the kill time instead of waiting)`
    - 19행 `s.run.lastBossKillAtMs = s.run.elapsedMs - 5000;` → `- 21000;`
    - 23행 `t.check('5s after the kill: pressure 3.0', Math.abs(p5 - 3.0) < 0.01, p5);` → `t.check('21s after the kill: pressure 4.05 (3.8 → 4.3 ramp)', Math.abs(p5 - 4.05) < 0.02, p5);`
      - 100ms 대기 동안 시간이 흘러 약 +0.0015 오차가 생기므로 허용 오차를 0.02로 둔다. 변수명 `p5`는 그대로 둬도 된다.
    - 35행 `t.check('2nd boss fight pressure holds at 4.2', Math.abs(pFight - 4.2) < 0.01, pFight);` → `'2nd boss fight pressure holds at 4.0'`, `Math.abs(pFight - 4.0) < 0.01`
  - `app/e2e/boss-gunship.mjs` 62행; modify
    - 체크 이름 `'after the first boss dies: 3s breather at 1.0, cycle clock at its 35s mark'` → `'after the first boss dies: 2s breather at 1.0, cycle clock at its 35s mark'`
    - 조건 `afterKill.sinceKill < 3000` → `afterKill.sinceKill < 2000`
    - 처치(55행 루프)와 읽기(58~61행) 사이가 2초를 넘으면 이 체크가 흔들릴 수 있다. 실패하고 `sinceKill`이 2000~3000이면 다음처럼 바꾼다: 조건을 `(afterKill.sinceKill < 2000 ? Math.abs(afterKill.p - 1.0) < 0.01 : afterKill.p >= 3.8)`로 바꾸고 `Math.abs(afterKill.p - 1.0) < 0.01` 항은 뺀다.
  - `grep -rn "4\.2\b\|4\.7\b\|3s breather\|pressure 3\.0" app/e2e`로 남은 옛 기대값을 찾아 같은 규칙으로 고친다.

### I04. README · 메모리 문서
- Related Files:
  - `README.md` :: `## 게임 규칙`의 `- **난이도**:` 줄; modify
    - 현재 문장: `1차 보스 처치 이후에는 처치 시각 기준으로 3초 숨 고르기(1.0) → 3.0(~13초) → 3.8(~23초) → 4.7까지 서서히(~40초) 오르고, 보스전 중에는 4.2로 유지됩니다(3차 보스부터는 보스마다 +0.8).`
    - 변경: `1차 보스 처치 이후에는 처치 시각 기준으로 2초 숨 고르기(1.0) 뒤 3.8에서 다음 보스가 오는 40초까지 4.3으로 서서히 오르고, 2차 보스전은 4.0으로 유지됩니다(이후 보스마다 +0.5: 3차 전 4.3→4.8, 3차 보스전 4.5 …).`
- 메모리 문서(`~/.claude/.../memory/difficulty-fallback-rule.md`)는 실행 Task에서 고치지 않는다. 계획 단계에서 이미 갱신했다.

## Acceptance Criteria
- [ ] 1차 보스 처치 후 2초 동안 1.0이고, 그 뒤 3.8에서 40초 시점 4.3까지 일정하게 오른다.
- [ ] 2차 보스전은 4.0이고, 3차 보스부터는 같은 모양에 보스마다 +0.5가 더해진다(숨 고르기 제외).
- [ ] 1차 보스 전과 1차 보스전 난이도는 그대로다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`, FPS ≥ 55
  - T01 키 교체까지 합친 전체 확인이다. 무작위로 흔들리는 체크(combat "2 unlock schedule"·"7 ultimate", mines "all ship kinds appear", weapon-powerups "Lv1 shot count", enemies "40s has charger"·"100s has defender")가 실패하면 해당 스위트를 다시 돌린다.

## Commit Message
```text
feat(difficulty): gentler climb between bosses (3.8 to 4.3), 2nd boss fight at 4.0

Plan: 2026-12-07-key-swap
Phase: P01-key-swap
Task: T02-post-boss-pressure

- after a kill: 2s breather, then a steady 3.8 -> 4.3 climb until the next boss is due
- 2nd boss fight 4.0; every later boss adds 0.5 (was 0.8), breather excluded
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: e4dae10
