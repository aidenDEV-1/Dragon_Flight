# Task: T06 주기적 보너스 아이템 드롭

## Status: pending

## Goal
적 처치와 무관하게 15–20초마다(보스가 살아 있으면 8–12초마다) 파워업 1개가 화면 위에서 떨어진다. 종류 비율은 처치 드롭과 같다(P60/S25/H15). 처치 드롭 12%는 그대로다.

## Decision Summary
- D07: 간격 균등 랜덤, 게임 시간 기준(일시정지 시 정지), x ∈ [40, GAME_WIDTH-40], 기존 `dropPowerup` 재사용.
- 보스 등장 순간 남은 대기 시간이 보스 간격보다 길면 당긴다(`min`), 보스 처치 후에는 다음 드롭부터 평시 간격.

## Implementation

### I01. 규칙 (순수)
- Related Files:
  - `app/src/logic/powerups.ts` :: `BONUS_DROP`, `nextBonusDelayMs`; modify
  - `app/src/logic/runState.ts` :: `RunState.nextBonusAtMs: number`; modify
#### Details
- ```ts
  export const BONUS_DROP = { minMs: 15000, maxMs: 20000, bossMinMs: 8000, bossMaxMs: 12000, edgeMarginPx: 40 } as const;
  /** random ∈ [0,1): uniform delay until the next bonus powerup. */
  export function nextBonusDelayMs(random: number, bossAlive: boolean): number;
  // round(min + random * (max - min))
  ```
- `createRunState()` 은 순수·결정적이어야 하므로 `nextBonusAtMs: BONUS_DROP.maxMs` 기본값을 넣고, 실제 랜덤 값은 GameScene.create 에서 덮어쓴다.

### I02. GameScene
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `create`, `update`, `spawnBoss`, `dropBonusPowerup`(신규); modify
#### Details
- create(): `this.run.nextBonusAtMs = nextBonusDelayMs(Math.random(), false);` — `this.run = createRunState()` 직후.
- update(): 스폰 블록 다음에
  ```ts
  if (now >= this.run.nextBonusAtMs) {
    this.dropBonusPowerup();
    this.run.nextBonusAtMs = now + nextBonusDelayMs(Math.random(), this.boss !== null);
  }
  ```
- `dropBonusPowerup()`: `this.dropPowerup(Phaser.Math.Between(BONUS_DROP.edgeMarginPx, GAME_WIDTH - BONUS_DROP.edgeMarginPx), -20);` — `dropPowerup` 은 y 가 화면 위(-20)여도 됨: `recycleOffscreen` 의 위쪽 한계는 `-OFFSCREEN_MARGIN - 40 = -80` 이라 즉시 회수되지 않는다.
- spawnBoss(): `this.run.nextBonusAtMs = Math.min(this.run.nextBonusAtMs, this.run.elapsedMs + nextBonusDelayMs(Math.random(), true));`
  - **Math.random 호출 순서 주의**: spawnBoss 의 기존 랜덤 사용 뒤에 둔다(보스 e2e 의 스텁 영향 최소화).
- 보너스 아이템은 처치 드롭과 같은 `powerups` 그룹(maxSize 20)을 공유 — 풀 고갈 시 조용히 건너뜀(기존 동작).

### I03. 테스트·e2e 결정성
- Related Files:
  - `app/test/logic/powerups.test.ts`; modify
  - `app/e2e/*.mjs` (weapon-powerups, ultimate, enemies, sniper, mines, boss-gunship, boss-fortress, boss-cycle, combat, dash, coins); modify
#### Details
- unit: `nextBonusDelayMs(0,false)=15000`, `(0.999,false)≈19995`, `(0,true)=8000`, `(0.5,true)=10000`; 범위 내.
- e2e: 랜덤 보너스 파워업이 픽업 체크(`flash` 텍스트, hp, shield, powerLevel)를 오염시킬 수 있다. `lib.mjs` 의 `start()` 끝에 `await page.evaluate(() => { window.__SKY_GAME__.scene.getScene('Game').run.nextBonusAtMs = Infinity; })` 를 추가해 **기본 비활성**. bonus 자체 검증은 `app/e2e/coins.mjs` 가 아닌 신규 체크로 `combat.mjs` 끝에 추가: `nextBonusAtMs = elapsedMs + 50` → 300ms 후 활성 powerup ≥ 1, 그 x ∈ [40,440]; 보스 생존 중 `spawnBoss` 이후 `nextBonusAtMs - elapsedMs ≤ 12000`.

## Acceptance Criteria
- [ ] 처치 없이도 15–20초마다 파워업이 화면 위에서 내려옴
- [ ] 보스 생존 중 8–12초 간격, 보스 등장 순간 대기 시간이 당겨짐
- [ ] 일시정지 중엔 드롭 타이머 정지(게임 시간 기준)
- [ ] 기존 e2e 스위트가 보너스 드롭으로 흔들리지 않음

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test` — PASS
- `npm --prefix app run build` — 성공
- (dev 서버) `npm --prefix app run e2e` — 전 스위트 PASS

## Commit Message
```text
feat(powerups): drop a bonus powerup every 15-20s, 8-12s during boss fights

Plan: 2026-11-29-weapon-dash-coins
Phase: P01-weapon-dash-coins
Task: T06-bonus-drops

- game-time timer independent of kills; same P/S/H weights as kill drops
- boss spawn pulls the next bonus closer
- e2e disables bonus drops by default for deterministic checks
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
