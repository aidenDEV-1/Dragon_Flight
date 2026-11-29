# Task: T05 코인 드롭·자석·HUD·게임오버·누적 저장

## Status: pending

## Goal
적을 처치하면 코인이 떨어지고(일반 30% 1개, 돌진형·방어형 2개, 보스 30개 흩뿌림), 기체 60px 안에 들어오면 기체로 끌려와 획득된다. HUD 에 이번 판 코인 수, 게임오버 화면에 이번 판 + 누적 코인이 보이고, 누적은 브라우저 localStorage 에 저장된다. 점수 공식은 바뀌지 않는다.

## Decision Summary
- D06: 수집 수치, 점수·서버 검증 불변, 저격형은 무적이라 코인 없음, 상점 범위 밖.
- 저장은 `localBest.ts` 와 같은 패턴(StorageLike 주입, 모든 접근 try/catch, 실패 시 무시).

## Implementation

### I01. 코인 규칙 (순수)
- Related Files:
  - `app/src/logic/coins.ts` :: `COIN`, `coinsForKill`, `coinMagnetVelocity`; new
  - `app/src/logic/runState.ts` :: `RunState.coins: number` (초기 0); modify
#### Details
- ```ts
  // Pure: must not import phaser.
  import type { ShipKind } from './enemyStats';
  export const COIN = {
    normalChance: 0.3,
    eliteCount: 2,        // charger, defender
    bossCount: 30,
    fallSpeed: 90,        // px/s
    magnetRadius: 60,     // px
    magnetSpeed: 420,     // px/s
    bossScatterVx: 140,   // ± px/s
    bossScatterVyMin: -180,
    bossScatterVyMax: -60,
    bossGravity: 260,     // px/s² for scattered boss coins
  } as const;

  /** random ∈ [0,1). sniper → 0 (immune, never killed in play). */
  export function coinsForKill(kind: ShipKind, random: number): number;
  // normal: random < 0.3 ? 1 : 0; charger/defender: 2; sniper: 0

  /** Velocity toward the player when inside the magnet radius, else null. */
  export function coinMagnetVelocity(coin: { x: number; y: number }, player: { x: number; y: number }): { vx: number; vy: number } | null;
  ```

### I02. 누적 저장
- Related Files:
  - `app/src/logic/coinBank.ts` :: `COIN_BANK_KEY`, `loadCoinBank`, `depositCoins`; new
#### Details
- ```ts
  export const COIN_BANK_KEY = 'skyadventure.coins';
  type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
  export function loadCoinBank(storage?: StorageLike | null): number;   // 없거나 깨짐 → 0; 정수·음수 아님 검증(Number.isSafeInteger && >= 0)
  export function depositCoins(amount: number, storage?: StorageLike | null): number; // 새 누적값 반환. amount 가 0 이하·비정수면 저장하지 않고 현재값 반환. setItem 실패 시에도 계산값 반환.
  ```
- 기본 storage 는 `localBest.ts` 의 `defaultStorage()` 와 동일 로직(window.localStorage 접근 try/catch). 중복을 피하려면 `localBest.ts` 의 `defaultStorage` 를 `export` 하고 재사용.

### I03. GameScene 코인 객체
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.Coin: 'coin'`; modify
  - `app/src/config/constants.ts` :: `COLORS.coin: 0xffca28`; modify
  - `app/src/scenes/BootScene.ts` :: 코인 12×12 (`COLORS.coin` 원 r6 + 안쪽 `0xfff8e1` 세로 막대 2×6 at (5,3)); modify
  - `app/src/scenes/GameScene.ts` :: 필드 `coins` 그룹, `dropCoins`, `updateCoins`, `onPlayerGetCoin`, `killEnemy`, `onBossDefeated`, `endRun`; modify
#### Details
- create(): `this.coins = this.physics.add.group({ defaultKey: TextureKeys.Coin, maxSize: 80 });` + `this.physics.add.overlap(this.player, this.coins, this.onPlayerGetCoin, undefined, this);`
- `dropCoins(x, y, n, scatter: boolean)`: n 번 `coins.get()` → `enableBody(true, x + jitter(±6), y, true, true)`; **풀 리셋**: `body.setGravityY(scatter ? COIN.bossGravity : 0)`, `setAngularVelocity(0)`, `setData('magnet', false)`. scatter 면 `setVelocity(rand(-140,140), rand(-180,-60))`, 아니면 `setVelocity(0, COIN.fallSpeed)`. 풀이 비면 조용히 중단.
- `killEnemy`: disable 전에 `const kind = getEnemyState(enemy).kind;` 읽고, disable 후 `const n = coinsForKill(kind, Math.random()); if (n) this.dropCoins(x, y, n, false);` — **기존 파워업 드롭 Math.random 호출 순서보다 뒤에** 둔다(e2e 가 Math.random 스텁 순서에 의존: 파워업 판정이 먼저).
- `onBossDefeated`: boss.destroy() 전에 `const { x, y } = this.boss.sprite;` 저장 후 `this.dropCoins(x, y, COIN.bossCount, true)`.
- `updateCoins()` (update 에서 recycleOffscreen 전에 호출): 활성 코인마다 `coinMagnetVelocity` 가 있으면 `body.setGravityY(0)`, velocity 설정, `setData('magnet', true)`. 자석이 한번 걸린 코인은 반경 밖으로 나가도 계속 추적(`magnet` true 면 반경 무시하고 방향 재계산) — 대쉬로 멀어져도 놓치지 않게.
- `onPlayerGetCoin`: `if (!coin.active) return; coin.disableBody(true, true); this.run.coins += 1;`
- `recycleOffscreen(this.coins)` 추가. 보스 코인은 위로 최대 ~62px 튀어오르므로(180²/(2·260)) 기존 위쪽 여유(-80)로 충분.
- `endRun`: `GameOverData` 에 `coins: this.run.coins` 추가.

### I04. HUD·게임오버
- Related Files:
  - `app/src/ui/Hud.ts` :: `coinText`; modify
  - `app/src/scenes/GameOverScene.ts` :: `GameOverData.coins`, 표시; modify
#### Details
- Hud: `this.coinText = make(GAME_WIDTH - 12, 56, '16px', COLORS.accent).setOrigin(1, 0);` topTexts 배열에 포함(보스 바 오프셋 따라감). `update` 에서 `setIfChanged(this.coinText, \`● ${run.coins}\`)`.
- GameOverScene: `GameOverData { kills; survivalMs; coins: number }`; `init` 에서 `coins: data.coins ?? 0` 복사. create 에서 `const total = depositCoins(coins);` 1회만 호출(**init 이 아니라 create 에서 1회** — 씬 재시작마다 중복 입금되지 않게 create 한 번에 한 번). 텍스트 `text(250, \`코인 +${coins}   (보유 ${total})\`, 18, COLORS.accent)` — 기존 bestText(215) 아래, 하단 안내(760) 위.
- 점수(`calculateScore`)·`recordLocalBest` 호출 인자는 그대로(코인 미포함).

### I05. 테스트
- Related Files:
  - `app/test/logic/coins.test.ts`, `app/test/logic/coinBank.test.ts`; new
#### Details
- coins: normal 0.29→1, 0.3→0; charger/defender 2; sniper 0; magnet: 거리 59 → 플레이어 방향 단위벡터×420, 61 → null, 거리 0 → `{vx:0, vy:0}`(NaN 금지).
- coinBank: 메모리 storage(Map 기반 stub)로 — 빈 상태 0; deposit 5 → 5, 다시 3 → 8; 깨진 JSON/음수/문자열 → 0 취급; setItem throw → 계산값 반환; null storage → 0 / amount 반환 안전.
- e2e(`app/e2e/coins.mjs` new, T07 에서 등록): `killEnemy` 는 Math.random 을 **파워업 판정 → 코인 판정** 순서로 부르므로 시퀀스 스텁으로 제어한다. `[0.99, 0.99]` → 파워업 X·코인 0개 확인, `[0.99, 0.1]` → 파워업 X·코인 1개 확인; 코인이 플레이어 쪽으로 이동해 획득 → `run.coins===1`, HUD `● 1`; 보스 처치 강제(`s.boss.health.hp=1` 후 탄) → 활성 코인 ≥ 20 생성; 게임오버 강제(`s.endRun()`) → GameOver 텍스트에 `코인 +` 포함, `localStorage['skyadventure.coins']` 증가.

## Acceptance Criteria
- [ ] 처치 종류별 코인 수가 규칙대로 떨어지고, 보스는 30개를 흩뿌림
- [ ] 60px 안에서 기체로 끌려와 획득, HUD 수치 증가
- [ ] 게임오버에 이번 판/보유 코인 표시, 새로고침 후에도 누적 유지
- [ ] 점수·최고 기록 계산 불변

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test` — PASS
- `npm --prefix app run build` — 성공
- (dev 서버) `node app/e2e/coins.mjs` 및 `npm --prefix app run e2e -- weapon-powerups ultimate` — PASS (Math.random 스텁 순서 회귀 확인)

## Commit Message
```text
feat(coins): drop coins with a magnet pickup and keep a browser-local bank

Plan: 2026-11-29-weapon-dash-coins
Phase: P01-weapon-dash-coins
Task: T05-coins

- normal 30% x1, charger/defender x2, boss scatters 30; snipers drop none
- coins within 60px home in on the ship; HUD shows the run's count
- game over shows run and banked coins; score formula unchanged
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
