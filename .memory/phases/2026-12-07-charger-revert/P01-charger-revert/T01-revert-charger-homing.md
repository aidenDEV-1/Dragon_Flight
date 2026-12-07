# Task: T01 돌진형 유도를 이전 방식으로 원복

## Status: done

## Goal
돌진형이 다시 **이전 방식**으로 움직이게 한다(사용자 요청: "돌진 방법만 바꾸기 전 방식으로").
- 생성 시 기체를 조준한다.
- 기체 30px 위에 닿을 때까지 초당 1.2rad로 휜다.
- 그 뒤에는 직진으로 지나간다.
2차 보스 전에 쓰던 아래 ±45° 콘 유도, 회피 시 낙하, 160px 확정 규칙과 그 코드를 모두 지운다.

## Decision Summary
- **D01·D02([결정 문서](../../../decisions/2026-12-07-charger-revert.md)):** 돌진형 움직임만 원복한다.
- 유지: `beforeSecondBoss`(저격형이 사용), `World.bossAlive()`(저격형·기본형 체력이 사용), `ENEMY_STATS.charger.maxHp: 2`, `normalEnemyHp`.
- 원복 대상 코드는 2c9a5ec에서 추가된 돌진형 부분뿐이다. `git revert`는 쓰지 않는다. 같은 커밋에 저격형 변경이 섞여 있고, 뒤 커밋(129816d)이 같은 import 줄을 고쳤기 때문이다. 손으로 지운다.

## Implementation

### I01. 순수 규칙 제거
- Related Files:
  - `app/src/logic/enemyStats.ts` :: `CHARGER`, `ChargerLock`, `DOWN`, `clampToDownCone`, `earlyChargerStep`; modify
#### Details
- `CHARGER`를 이전 한 줄로 되돌린다.
  ```ts
  export const CHARGER = { turnRadPerSec: 1.2, accel: 120, maxSpeedMul: 2.5, stopSteerAboveMarginPx: 30 } as const;
  ```
  - 지우는 필드: `earlyConeRad`, `earlyCommitAbovePx`, `releaseTurnRadPerSec`와 각 주석
- `steerHeading` 함수 바로 아래 블록을 통째로 지운다.
  - 지울 범위: `/** early charger lock: ... */`로 시작하는 `export type ChargerLock`부터 `earlyChargerStep` 함수의 닫는 `}`까지
  - 포함 항목: `ChargerLock` 타입, `const DOWN = Math.PI / 2;`, `clampToDownCone`, `earlyChargerStep`
- 다른 함수(`steerHeading`, `DEFENDER`, `normalEnemyHp` 등)와 import(`import { type EnemyKind, NEXT_BOSS_DELAY_MS } from './difficulty';`)는 그대로 둔다.

### I02. 상태 · 생성 · 이동 원복
- Related Files:
  - `app/src/entities/world.ts` :: import, `EnemyState.chargerLock`; modify
  - `app/src/entities/enemies.ts` :: import, `spawnShip`, `updateEnemy` `case 'charger'`; modify
#### Details
- `world.ts`
  - import: `import type { ChargerLock, DefenderShield, ShipKind } from '../logic/enemyStats';` → `import type { DefenderShield, ShipKind } from '../logic/enemyStats';`
  - `EnemyState`에서 아래 두 줄을 지운다.
    ```ts
    /** charger spawned before the 2nd boss: gentle down-cone homing state; null = the regular (late) homing */
    chargerLock: ChargerLock | null;
    ```
  - `World.bossAlive()`·`sinceBossKillMs()`는 그대로 둔다.
- `enemies.ts`
  - `import { beforeSecondBoss } from '../logic/difficulty';` 줄을 지운다. 이 파일에서 다른 사용처가 없어야 한다(`grep -n beforeSecondBoss app/src/entities/enemies.ts`로 확인).
  - `../logic/enemyStats` import에서 `clampToDownCone, `와 `earlyChargerStep, `만 뺀다. `normalEnemyHp` 등 나머지는 그대로 둔다.
  - `spawnShip` 상태 리터럴에서 `    chargerLock: null,` 줄을 지운다.
  - charger 초기화 블록을 되돌린다.
    - 현재:
      ```ts
      } else if (kind === 'charger') {
        const early = beforeSecondBoss(world.bossesDefeated(), world.bossAlive());
        state.chargerLock = early ? 'homing' : null;
        const aim = angleTo(enemy, world.player);
        state.heading = early ? clampToDownCone(aim) : aim;
        state.speed = ...
      ```
    - 변경:
      ```ts
      } else if (kind === 'charger') {
        state.heading = angleTo(enemy, world.player);
        state.speed = ...
      ```
      - `state.speed`·`setVelocity`·`setRotation` 줄은 그대로 둔다.
  - `updateEnemy`의 `case 'charger'` 유도 부분을 되돌린다.
    - 현재:
      ```ts
      if (st.chargerLock) {
        // before the 2nd boss: down-cone homing; a dodge (player outside the cone) releases it to fall straight down
        const r = earlyChargerStep(st.heading, st.chargerLock, enemy, world.player, dtMs);
        st.heading = r.heading;
        st.chargerLock = r.lock;
      } else if (enemy.y < world.player.y - CHARGER.stopSteerAboveMarginPx) {
        // from the 2nd boss on: weak homing until it reaches the player's height, then fly straight past
        st.heading = steerHeading(st.heading, angleTo(enemy, world.player), (CHARGER.turnRadPerSec * dtMs) / 1000);
      }
      ```
    - 변경:
      ```ts
      // weak homing: steer only until it reaches the player's height, then fly straight past
      if (enemy.y < world.player.y - CHARGER.stopSteerAboveMarginPx) {
        st.heading = steerHeading(st.heading, angleTo(enemy, world.player), (CHARGER.turnRadPerSec * dtMs) / 1000);
      }
      ```
    - 아래의 가속·`setVelocity`·`setRotation`·`break`는 그대로 둔다.
- 확인: `grep -rn "chargerLock\|earlyChargerStep\|clampToDownCone\|ChargerLock\|earlyConeRad\|earlyCommitAbovePx\|releaseTurnRadPerSec" app/src app/test app/e2e` → 결과 0건(I03까지 끝난 뒤)

### I03. 테스트 · e2e · README
- Related Files:
  - `app/test/logic/enemyStats.test.ts`; modify
    - import에서 `CHARGER, `, `clampToDownCone, `, `earlyChargerStep, `를 뺀다. `NORMAL_HP, normalEnemyHp` 등 나머지는 그대로 둔다.
      - `CHARGER`를 다른 테스트가 쓰지 않는지 `grep -n "CHARGER" app/test/logic/enemyStats.test.ts`로 확인한다. 쓰면 남긴다.
    - `describe('early charger', () => { ... });` 블록 전체를 지운다(`describe('normalEnemyHp'` 앞의 빈 줄 하나는 남긴다).
  - `app/test/logic/difficulty.test.ts`: `describe('beforeSecondBoss')`는 **그대로 둔다**(함수가 남는다).
  - `app/e2e/enemies.mjs`; modify
    - 지울 범위: `// before boss 2: a charger that has committed keeps its line when the player sidesteps` 줄부터 `t.check('late charger uses the regular homing', lateLock === null, lateLock);` 줄까지
      - 포함 항목: `r3`, `c1`, `c2` 체크와 `lateLock` 체크
    - 바로 뒤의 `// normal HP by boss stage ...` 체크와 `charger HP capped at 2` 체크는 그대로 둔다.
    - 기존 `'charger homes in and rams: hp-1, no kill credit'`과 `'charger shot down: kill +1'`은 그대로 통과해야 한다. 원래 이전 방식을 기준으로 만든 체크다.
  - `README.md` :: `## 게임 규칙`의 돌진형 줄; modify
    - 현재: `  - 돌진형(30초~): 좌·우 상단에서 약하게 따라오며 돌진, 부딪히면 체력 −1. 2차 보스가 나오기 전에는 아래 방향(±45°)으로만 휘고, 옆·위로 피하면 그대로 아래로 떨어짐. 체력 최대 2`
    - 변경: `  - 돌진형(30초~): 좌·우 상단에서 약하게 따라오며 돌진, 부딪히면 체력 −1. 체력 최대 2`
    - 저격형 줄("2차 보스가 나오기 전에는 위에서만")은 그대로 둔다.

## Acceptance Criteria
- [ ] 돌진형이 모든 단계에서 기체 30px 위까지 약하게 따라오고, 그 뒤 직진으로 지나간다(2c9a5ec 이전과 같다).
- [ ] 저격형 "2차 보스 전 위에서만"과 돌진형 체력 최대 2는 그대로다.
- [ ] 콘 유도 관련 코드·상태·테스트가 남아 있지 않다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs enemies sniper boss-gunship coins` — PASS
  - enemies의 "100s has defender"는 무작위로 흔들리는 체크다. 실패하면 한 번 더 돌린다.

## Commit Message
```text
revert(charger): back to the original weak homing at every stage

Plan: 2026-12-07-charger-revert
Phase: P01-charger-revert
Task: T01-revert-charger-homing

- charger steers toward the ship until 30px above it, then flies straight (as before 2c9a5ec)
- removes the early down-cone homing (earlyChargerStep, clampToDownCone, chargerLock) and its tests
- top-only early snipers and the charger HP cap of 2 stay
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
