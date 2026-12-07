# Task: T06 보스 처치 40초 뒤 다음 보스 · 보스 사이 난이도 일정 · 보스 점수 · 통합 검증

## Status: done

## Goal
1. **보스 간격:** 1차 보스는 지금처럼 75초에 나온다. 그 뒤로는 모든 보스가 **앞 보스 처치 40초 뒤**에 나온다.
   - 지금은 1차를 빨리 잡을수록 2차까지 오래 기다린다(예: 1:40에 잡으면 4:15 등장).
2. **보스 점수:** 보스에게 준 피해 1당 **10점**, n번째 보스 처치 시 **n×5000점**을 `bossScore`로 따로 쌓는다.
   - 점수 공식: `처치 수 + 생존 초×10 + bossScore`(서버와 공유하는 공식)
   - 처치 수는 진짜 처치 수만 센다(기존 보스 처치 시 kills +5000 제거).
3. **보스 사이 난이도 일정(D07):** 1차 처치 이후의 압박은 처치 시각 기준으로 정한다.
   - 0~3초: 1.0(숨 고르기)
   - 3~13초: 3.0
   - 13~23초: 3.8
   - 23~40초: 3.8 → 4.7(서서히)
   - 40초에 다음 보스. 보스전 중 4.2
   - 3차부터는 모든 값에 보스마다 +0.8(숨 고르기 제외)
4. e2e 12개 스위트로 이 계획(T01~T06)을 마무리한다.

## Decision Summary
- **D02(2026-12-07):**
  - 보스를 잡는 순간 주기 시계를 `{ cycle: c + 1, startMs: now − 35s }`로 맞춘다. 그러면 새 주기의 35초 지점이라 40초 뒤에 75초 표시를 지나 보스가 나온다.
  - `prevCycleTime`도 같은 값(35초)으로 맞춰야 즉시 등장하지 않는다.
  - 보스가 살아 있으면 시계가 멈추는 규칙은 유지한다. 기존 `restartCycleIfLate`는 이 함수로 대체한다.
- **D03(2026-12-07):**
  - `bossScore`는 정수다. 소수 피해는 `bossDamageCarry`에 누적한 뒤 정수로 넘긴다.
  - 궁극기의 보스 피해도 점수에 포함한다.
  - e2e가 `s.onBossDamaged(s.boss.hit(...))`로 직접 깎는 피해는 점수 계산을 거치지 않는다(처치 보상은 `onBossDefeated`에서 들어감).
- **공유 공식:** `api/src/domain/scoring.ts`(브라우저 `@shared/scoring` 별칭으로 공유). `GameResult.bossScore`는 선택 필드라 예전 요청과 호환된다.

## Implementation

### I01. 보스 간격
- Related Files:
  - `app/src/logic/difficulty.ts` :: `NEXT_BOSS_DELAY_MS`, `restartCycleAfterBoss`(신규), `restartCycleIfLate`(삭제); modify
  - `app/src/scenes/GameScene.ts` :: `onBossDefeated`; modify
#### Details
- ```ts
  /** After a boss dies the next one comes this long later (the first boss still comes at 75s). */
  export const NEXT_BOSS_DELAY_MS = 40_000;

  /** Kill → the next cycle starts so that its boss mark (75s) is NEXT_BOSS_DELAY_MS away. */
  export function restartCycleAfterBoss(clock: CycleClock, nowMs: number): CycleClock {
    return { cycle: clock.cycle + 1, startMs: nowMs - (BOSS_SPAWN_IN_CYCLE_MS - NEXT_BOSS_DELAY_MS) };
  }
  ```
  - `CycleClock` 주석의 "next cycle starts from 0 at the moment the boss dies"를 "next cycle starts at its 35s mark when the boss dies (next boss 40s later)"로 고친다.
- `onBossDefeated`:
  - `this.cycleClock = restartCycleIfLate(this.cycleClock, this.run.elapsedMs);` → 다음 두 줄로 교체한다.
    ```ts
    this.cycleClock = restartCycleAfterBoss(this.cycleClock, this.run.elapsedMs);
    this.prevCycleTime = cycleTimeOf(this.cycleClock, this.run.elapsedMs); // 35s: the 75s crossing comes 40s later
    ```
  - import 정리: `restartCycleIfLate` → `restartCycleAfterBoss`
- 1차 처치 이후의 압박은 주기 곡선이 아니라 I01-2의 일정을 따른다. 주기 시계는 **보스 등장 시각과 보스 체력·패턴 가속(주기 번호)**에만 쓰인다.

### I01-2. 보스 사이 난이도 일정 (D07)
- Related Files:
  - `app/src/logic/difficulty.ts` :: `DifficultyContext`, `POST_BOSS`, `postBossPressure`, `bossFightPressure`, `getPressure`; modify
  - `app/src/logic/runState.ts` :: `lastBossKillAtMs`; modify — `/** game time of the last boss kill (−Infinity before the first) */ lastBossKillAtMs: number;`, 초기값 `-Infinity`
  - `app/src/scenes/GameScene.ts` :: `getDifficulty`·`unlockedKinds` 호출의 ctx, `onBossDefeated`; modify
#### Details
- `DifficultyContext`에 선택 필드를 추가한다(기존 호출·테스트 호환).
  ```ts
  export interface DifficultyContext {
    bossAlive: boolean;
    /** bosses killed so far (default 0: cycle-curve rules) */
    bossesDefeated?: number;
    /** ms since the last boss kill (needed once bossesDefeated ≥ 1) */
    sinceBossKillMs?: number;
  }
  ```
- 상수와 함수:
  ```ts
  /** Between bosses after the first kill (D07). Values get +perBoss for each boss beyond the first (breather excluded). */
  export const POST_BOSS = {
    breatherMs: 3000, breather: 1.0,
    step1UntilMs: 13000, step1: 3.0,
    step2UntilMs: 23000, step2: 3.8,
    rampUntilMs: 40000, rampTo: 4.7,
    bossFight: 4.2,
    perBoss: 0.8,
  } as const;

  export function postBossPressure(sinceKillMs: number, bossesDefeated: number): number {
    const bonus = POST_BOSS.perBoss * Math.max(0, bossesDefeated - 1);
    const t = Math.max(0, sinceKillMs);
    if (t < POST_BOSS.breatherMs) return POST_BOSS.breather;
    if (t < POST_BOSS.step1UntilMs) return POST_BOSS.step1 + bonus;
    if (t < POST_BOSS.step2UntilMs) return POST_BOSS.step2 + bonus;
    const k = Math.min(1, (t - POST_BOSS.step2UntilMs) / (POST_BOSS.rampUntilMs - POST_BOSS.step2UntilMs));
    return POST_BOSS.step2 + (POST_BOSS.rampTo - POST_BOSS.step2) * k + bonus;
  }

  /** Pressure while the 2nd, 3rd, … boss is alive (flat). */
  export function bossFightPressure(bossesDefeated: number): number {
    return POST_BOSS.bossFight + POST_BOSS.perBoss * Math.max(0, bossesDefeated - 1);
  }
  ```
- `getPressure(ct, ctx)` 맨 앞에 추가한다. 1차 처치 전에는 기존 로직(주기 0 곡선, 1차 보스 램프)이 그대로 동작한다.
  ```ts
  const defeated = ctx.bossesDefeated ?? 0;
  if (defeated >= 1) {
    return ctx.bossAlive ? bossFightPressure(defeated) : postBossPressure(ctx.sinceBossKillMs ?? 0, defeated);
  }
  ```
- `GameScene`:
  - `update()`의 ctx 생성(`const ctx = { bossAlive: this.boss !== null };`)을 다음으로 바꾼다.
    `const ctx = { bossAlive: this.boss !== null, bossesDefeated: this.run.bossesDefeated, sinceBossKillMs: now - this.run.lastBossKillAtMs };`
    - `getDifficulty(ct, ctx)`와 `spawnByKind(ct, ctx)` → `unlockedKinds(ct, ctx)`가 같은 ctx를 받는다.
    - `unlockedKinds`는 새 필드를 쓰지 않으므로 해금 규칙은 그대로다.
  - `onBossDefeated()`: `this.run.bossesDefeated += 1;` 근처에 `this.run.lastBossKillAtMs = this.run.elapsedMs;`를 추가한다.
  - `create()`의 초기 `getDifficulty(this.prevCycleTime, { bossAlive: false })`는 그대로 둔다(defeated 0).
- **되돌릴 안 메모(D07):** 너무 쉬우면 2차 처치 이후(n ≥ 2)를 예전 규칙(주기 곡선 + 주기당 3.4)으로 되돌린다. 이 Task에서는 구현하지 않는다.

### I02. 보스 점수 (클라이언트)
- Related Files:
  - `app/src/logic/boss.ts` :: `BOSS.killCredit`(삭제), `BOSS_SCORE`, `bossKillScore`(신규); modify
  - `app/src/logic/runState.ts` :: `bossScore`, `bossDamageCarry`; modify
  - `app/src/scenes/GameScene.ts` :: `damageBoss`(신규), `onBulletHitBoss`, `useUltimate`, `onBossDefeated`, `endRun`; modify
  - `app/src/scenes/GameOverScene.ts` :: `GameOverData.bossScore`, `init`, `create`; modify
  - `app/src/logic/localBest.ts` :: `LocalBest.bossScore?`, `loadLocalBest`, `recordLocalBest`; modify
#### Details
- `boss.ts`:
  ```ts
  /** Boss score: 10 points per damage dealt, n × 5000 for the n-th boss killed. */
  export const BOSS_SCORE = { perDamage: 10, killBase: 5000 } as const;
  export function bossKillScore(nth: number): number { return Math.max(0, Math.trunc(nth)) * BOSS_SCORE.killBase; }
  ```
  - `BOSS.killCredit`를 삭제한다(`grep -rn "killCredit" app/src app/test app/e2e`로 모든 사용처를 정리).
- `runState.ts`: `/** score from bosses: damage × 10 + n-th kill × 5000 (integer) */ bossScore: number;`, `/** fractional damage points not yet added to bossScore */ bossDamageCarry: number;`를 추가하고, `createRunState`에서 둘 다 0으로 둔다.
- `GameScene`:
  - 신규:
    ```ts
    /** All damage to the boss goes through here so it is scored (10 per hp). */
    private damageBoss(amount: number, now: number, ignoreInvuln = false): void {
      if (!this.boss) return;
      const before = this.boss.health.hp;
      const r = this.boss.hit(amount, now, ignoreInvuln);
      const dealt = Math.max(0, before - Math.max(0, r.health.hp));
      this.run.bossDamageCarry += dealt * BOSS_SCORE.perDamage;
      const whole = Math.floor(this.run.bossDamageCarry);
      this.run.bossScore += whole;
      this.run.bossDamageCarry -= whole;
      this.onBossDamaged(r);
    }
    ```
    - `Boss.hit`의 세 번째 인자 이름·의미는 `app/src/entities/boss.ts`에서 확인한다(무적 무시 플래그로 추정). 시그니처가 다르면 맞춘다.
  - `onBulletHitBoss`: `this.onBossDamaged(this.boss.hit(shot.damage, now));` → `this.damageBoss(shot.damage, now);`
  - `useUltimate`: `this.onBossDamaged(this.boss.hit(this.boss.health.maxHp * (final ? ...), now, true));` → `this.damageBoss(this.boss.health.maxHp * (final ? ULT_FINAL_BOSS_RATIO : ULT_BOSS_DAMAGE_RATIO), now, true);`
  - `onBossDefeated`:
    - `this.run.kills += BOSS.killCredit;` → 삭제
    - `this.run.bossesDefeated += 1;` 다음에 `const reward = bossKillScore(this.run.bossesDefeated); this.run.bossScore += reward;`
    - `this.hud.flash(\`BOSS DEFEATED +${BOSS.killCredit}\`);` → `this.hud.flash(\`BOSS DEFEATED +${reward}\`);`
  - `endRun()`의 `GameOverData`에 `bossScore: this.run.bossScore,`를 추가한다.
- `GameOverScene`:
  - `GameOverData`에 `/** boss damage × 10 + kill rewards */ bossScore: number;`를 추가한다. `init`에서는 `bossScore: data.bossScore ?? 0`
  - `create`:
    - 140행 문구 → `처치 ${kills}   생존 ${formatClock(survivalMs, true)}   보스 ${bossScore}`
    - 175행 → `점수 ${calculateScore(kills, survivalMs, bossScore)}`
    - `recordLocalBest({ kills, survivalMs, bossScore })`
- `localBest.ts`:
  - `LocalBest`에 `bossScore?: number`를 추가한다.
  - `recordLocalBest`: `calculateScore(result.kills, result.survivalMs, result.bossScore ?? 0)`
  - `loadLocalBest`: 반환 객체에 `...(typeof v.bossScore === 'number' ? { bossScore: v.bossScore } : {})`를 넣는다(예전 저장값 호환).

### I03. 공유 점수 공식 (api/domain)
- Related Files:
  - `api/src/domain/scoring.ts` :: `MAX_BOSS_SCORE`, `GameResult.bossScore?`, `calculateScore`, `isValidGameResult`; modify
  - `api/src/services/submitScore.ts` :: 점수 계산 줄(48행 부근); modify
#### Details
- ```ts
  export const MAX_BOSS_SCORE = 10_000_000;

  export interface GameResult {
    kills: number;
    survivalMs: number;
    /** integer, 0..MAX_BOSS_SCORE; optional for older clients */
    bossScore?: number;
  }

  /** score = kills × 1 + floor(survivalMs / 1000) × 10 + bossScore */
  export function calculateScore(kills: number, survivalMs: number, bossScore = 0): number {
    return kills * KILL_POINTS + Math.floor(survivalMs / 1000) * SURVIVAL_POINTS_PER_SECOND + bossScore;
  }
  ```
  - `isValidGameResult`: 기존 조건 `&& (candidate.bossScore === undefined || isIntInRange(candidate.bossScore, MAX_BOSS_SCORE))`
- `submitScore.ts`: `calculateScore(result.kills, result.survivalMs)` → `calculateScore(result.kills, result.survivalMs, result.bossScore ?? 0)`
  - 저장소 엔티티에 `bossScore` 필드를 따로 저장하는 일은 하지 않는다(범위 밖, 랭킹 작업 때). 점수(`score`)에만 반영된다.
- 파일 상단의 "domain은 순수 TS" 규칙을 지킨다.

### I04. 테스트 · e2e · 문서
- Related Files:
  - `app/test/logic/difficulty.test.ts`; modify
    - `restartCycleIfLate` 테스트(182·191행 부근)를 교체한다.
      - `restartCycleAfterBoss({cycle:0,startMs:0}, 100_000)` → `{ cycle: 1, startMs: 65_000 }`
      - `cycleTimeOf(그 결과, 100_000).inCycleMs === 35_000`
      - 40초 뒤(140_000)에 `inCycleMs === 75_000`
  - `app/test/logic/difficulty.test.ts`(추가): `postBossPressure`
    - `(0,1)=1.0`, `(2999,1)=1.0`, `(3000,1)=3.0`, `(12999,1)=3.0`, `(13000,1)=3.8`, `(23000,1)=3.8`, `(31500,1)≈4.25`, `(40000,1)=4.7`, `(60000,1)=4.7`
    - `(5000,2)=3.8`(+0.8), `(1000,3)=1.0`(숨 고르기에는 보너스 없음)
    - `bossFightPressure(1)=4.2`, `(2)=5.0`
    - `getPressure(toCycleTime(10_000), { bossAlive:false, bossesDefeated:1, sinceBossKillMs:15_000 })=3.8`
    - 기존 케이스(`bossesDefeated` 생략)는 그대로 통과한다.
  - `app/test/logic/boss.test.ts`: `bossKillScore(1)=5000`, `(3)=15000`, `(0)=0`. `killCredit` 관련 테스트가 있으면 삭제한다.
  - `app/test/logic/localBest.test.ts`:
    - `bossScore`를 넘기면 점수에 더해진다.
    - 예전 저장값(bossScore 없음)도 읽힌다.
  - `api/test/domain/scoring.test.ts`:
    - `calculateScore(5, 1000, 300) === 315`
    - `isValidGameResult({kills:1,survivalMs:1,bossScore:5})`는 true, `bossScore: -1`·`1.5`·`MAX_BOSS_SCORE+1`은 false, 생략하면 true
  - `api` 서비스 테스트에 점수 기대값이 있으면 `bossScore` 생략 시 같은 값이 나오는지 확인한다(`grep -rn "calculateScore\|score:" api/test`).
  - e2e:
    - `boss-gunship.mjs` 55행 `defeat: +5000 kills ...` → `dead` 객체에 `bossScore: s.run.bossScore`를 추가한다. 조건은 `dead.bossScore >= 5000 && dead.kills < k0 + 100`, 이름은 `'defeat: boss score +5000 (n=1), bar hidden, HUD restored'`다.
    - `combat.mjs` 79행 `6 defeat: +5000 kills` → 같은 방식으로 `bossScore >= 5000`
    - `coins.mjs` `score ignores coins`: 기대 점수 `s.run.kills + floor(elapsed/1000)*10` → `+ s.run.bossScore`를 더한다. 이 테스트는 보스를 잡으므로 bossScore가 5000 이상이다.
    - `boss-cycle.mjs`: 주기 규칙 체크 3개를 새 규칙으로 바꾼다.
      - `on-time kill keeps the cycle clock` → 처치 후 `cycleClock.cycle === 1 && startMs === 처치시각 − 35000`
      - `boss alive past 180s: ...`(1차 보스 2.4 고정)는 시계 정지 규칙이 그대로라 유지한다.
      - `late kill starts cycle 1 at the death time` → `restarted.clock.startMs ≈ deathAt − 35000 && restarted.ct.inCycleMs ≈ 35000`. 압박 기대값 3.8은 주기 1의 35초 값(약 1.1 + 3.4 = 4.5)으로 바꾸고, `curvePressure(35) + 3.4`를 import해 비교한다.
      - `cycle-1 fortress spawns 75s after the restart` → **처치 40초 뒤** 요새가 나온다.
      - 실행자는 파일을 읽고 각 체크의 시간 이동(`s.run.elapsedMs = ...`)을 새 규칙에 맞게 고친다.
    - `boss-fortress.mjs`의 `cycle 3: gunship returns with 700 HP`(70행 부근):
      - 요새 처치 후 `elapsedMs = 434500` 점프는 새 규칙에서 보스를 만들지 않는다.
      - 대신 처치 직후 `const killAt = s.run.elapsedMs`를 저장하고, `s.run.elapsedMs = killAt + 39_500`으로 옮긴 뒤 1초 기다려 `kind === 'A' && max === 700 && cycle === 2`를 확인한다.
    - 새 체크(`boss-cycle.mjs` 끝): 1차를 75초에 잡은 뒤 **40초 후 2차(요새)**가 나온다(`kind === 'B'`, 등장 시각 − 처치 시각 ∈ [39 000, 41 500]).
      - 같은 흐름에서 처치 후 1초에 `s.diff.pressure ≈ 1.0`, 처치 후 5초에 `≈ 3.0`인지 확인한다(`s.run.elapsedMs`를 직접 옮기지 말고 실제로 기다려 샘플링한다. 정확히 맞추려면 `s.run.lastBossKillAtMs`를 조정해도 된다).
      - 2차 보스가 나온 뒤에는 `≈ 4.2`인지 확인한다.
      - `late kill` 체크의 압박 기대값(3.8 또는 주기 35초 값)은 **처치 직후 1.0**으로 바꾼다.
  - `README.md` :: 보스 2종 줄과 점수 설명; modify
    - `2차 보스부터는 주기 끝(180초)까지 살아 있으면 난이도가 그 주기의 끝 값에서 멈추고, 보스를 처치하는 순간 다음 주기가 0초부터 시작합니다` → `1차 보스는 75초, 그 뒤로는 앞 보스 처치 40초 뒤에 다음 보스가 나옵니다. 2차 보스부터는 오래 살아 있으면 난이도가 그 주기의 끝 값에서 멈춥니다`
    - `처치 시 **처치 수 +5000**` → `보스 점수: 피해 1당 10점 + n번째 보스 처치 n×5000점`
    - 점수 공식 문구가 있으면 `+ 보스 점수`를 추가한다(`grep -n "점수" README.md`).

### I05. 통합 검증
- e2e 12개 스위트를 백그라운드와 로그 파일로 돌린다(소스 수정 후 몇 초 대기).
- 무작위 흔들림 5건(combat "2 unlock schedule"·"7 ultimate", mines "all ship kinds appear", weapon-powerups "Lv1 shot count", enemies "40s has charger")은 해당 스위트를 다시 돌려 확인하고 보고한다.

## Acceptance Criteria
- [ ] 1차 보스는 75초에, 이후 보스는 앞 보스 처치 40초 뒤에 나온다.
- [ ] 처치 후 압박이 1.0(3초) → 3.0(~13초) → 3.8(~23초) → 4.7(~40초)로 오르고, 2차 이후 보스전 중에는 4.2(+0.8/보스)다.
- [ ] 보스 피해 1당 10점, n번째 처치 n×5000점이 `bossScore`로 쌓이고, 게임오버 화면과 최고 기록 점수에 반영된다. 처치 수에는 더해지지 않는다.
- [ ] 공유 점수 공식과 검증이 `bossScore`(선택)를 받으며 예전 요청과 호환된다(api 테스트 PASS).
- [ ] e2e 12개 스위트 PASS, FPS 기준 유지.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix api test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`

## Commit Message
```text
feat(boss): next boss 40s after each kill, and score boss damage and kills

Plan: 2026-12-07-dragon-integration
Phase: P01-dragon-integration
Task: T06-boss-pace-score

- killing a boss restarts the cycle at its 35s mark, so the next boss comes 40s later
- after the first kill, pressure follows a kill-relative schedule (1.0 breather, 3.0, 3.8, ramp to 4.7; boss fights 4.2, +0.8 per later boss)
- bossScore = 10 per damage + n x 5000 for the n-th kill; shared score formula and validation accept it
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
