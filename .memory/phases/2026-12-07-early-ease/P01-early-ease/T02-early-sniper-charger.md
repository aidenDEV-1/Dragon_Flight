# Task: T02 2차 보스 전: 저격형은 위에서만, 돌진형은 아래 방향으로만 유도

## Status: done

## Goal
2차 보스가 나타나기 전까지 두 가지를 완화한다(사용자 요청: "저격형은 위에서 아래로만", "유도형은 위에서 아래로만 유도, 피하면 그대로 낙하").
- **저격형:** 화면 위에서만 나온다(1차 보스 처치 뒤의 좌·우·아래 등장은 2차 보스 등장부터).
- **돌진형:** 진행 방향이 수직 아래 ±45° 안에서만 휜다. 기체가 그 범위를 벗어나면 유도를 끊고 아래로 떨어진다.
2차 보스가 나타난 뒤에는 지금 규칙 그대로다.

## Decision Summary
- **D02~D04([결정 문서](../../../decisions/2026-12-07-early-ease.md)):**
  - "2차 보스 전" = `bossesDefeated <= 0 || (bossesDefeated === 1 && !bossAlive)`. 지금의 `sniperCapApplies`와 같은 기준이다.
  - 저격형은 위에서만 등장하고 기체를 조준한다(조준 방식은 그대로).
  - 돌진형은 ±45° 콘 안에서 유도한다. 기체가 콘 밖이면 '풀림' 상태가 되어 수직 아래로 방향을 바로잡는다. 기체 160px 위에 닿으면 '확정' 상태가 되어 방향을 고정한다.
  - 돌진형 규칙은 **생성 시점**에 정한다. 2차 보스 등장 전에 나온 돌진형은 끝까지 완화 규칙을 따른다.
- 사용자는 ±35°를 골랐다. 하지만 돌진형이 좌·우 모서리(x=20/556, y=-20)에서 나오고, 반대편 끝 기체까지 각이 약 38°라 35°면 나오자마자 풀린다. 그래서 45°로 정했다.

## Implementation

### I01. "2차 보스 전" 공통 판정
- Related Files:
  - `app/src/logic/difficulty.ts` :: `beforeSecondBoss`(new); modify
  - `app/src/logic/sniper.ts` :: `sniperCapApplies`; modify
#### Details
- `difficulty.ts`의 `NEXT_BOSS_DELAY_MS` 선언 바로 아래에 추가한다.
  ```ts
  /** Until the 2nd boss appears (no kill yet, or one kill and no boss on screen): the gentler early rules apply. */
  export function beforeSecondBoss(bossesDefeated: number, bossAlive: boolean): boolean {
    return bossesDefeated <= 0 || (bossesDefeated === 1 && !bossAlive);
  }
  ```
- `sniper.ts`: 파일 맨 위 주석(`// Pure: must not import phaser.`) 다음 줄에 `import { beforeSecondBoss } from './difficulty';`를 넣는다. `sniperCapApplies` 본문을 바꾼다.
  ```ts
  export function sniperCapApplies(bossesDefeated: number, bossAlive: boolean): boolean {
    return beforeSecondBoss(bossesDefeated, bossAlive);
  }
  ```
  - `difficulty.ts`는 `sniper.ts`를 import하지 않으므로 순환 참조가 없다(`grep -n "import" app/src/logic/difficulty.ts`로 확인).

### I02. World에 보스 존재 여부 추가
- Related Files:
  - `app/src/entities/world.ts` :: `World`; modify
  - `app/src/scenes/GameScene.ts` :: `create()`의 `this.world = { ... }`(326~335행); modify
#### Details
- `World` 인터페이스의 `bossesDefeated(): number;` 아래에 추가한다.
  ```ts
  /** a boss is on screen (this.boss !== null) */
  bossAlive(): boolean;
  ```
- `GameScene`의 world 리터럴에서 `bossesDefeated: () => this.run.bossesDefeated,` 아래에 추가한다.
  ```ts
  bossAlive: () => this.boss !== null,
  ```
- `grep -rn "bossesDefeated: ()" app/src app/test`로 `World`를 만드는 다른 곳이 없는지 확인한다(현재 GameScene 한 곳뿐). 있으면 같이 추가한다.

### I03. 저격형: 2차 보스 전에는 위에서만
- Related Files:
  - `app/src/entities/sniper.ts` :: `initSniper`(12행); modify
#### Details
- import에 `sniperCapApplies`를 추가한다: `import { type EdgeSide, fireAgeMs, pickEdgeSide, pickLaserSide, pickSniperMode, SNIPER, sniperCapApplies, sniperTimeline } from '../logic/sniper';`
- 현재:
  ```ts
  // after the first boss, laser snipers may come from any edge (one extra random only then: stubbed sequences stay valid)
  if (mode === 'laser' && world.bossesDefeated() >= 1) side = pickLaserSide(Math.random());
  ```
- 변경:
  ```ts
  // until the 2nd boss appears laser snipers only come from the top; afterwards from any edge
  // (one extra random only then: stubbed sequences stay valid)
  if (mode === 'laser' && !sniperCapApplies(world.bossesDefeated(), world.bossAlive())) side = pickLaserSide(Math.random());
  ```
- 위쪽 저격형의 위치(`target = { x, y: SNIPER.edgeInset }`)와 조준(`angleTo(enemy, player)`)은 그대로다.
- `logic/sniper.ts`의 `pickLaserSide` 주석 `/** After the first boss: ...` → `/** From the 2nd boss on: laser snipers enter from any edge (quarters: top, left, right, bottom). */`

### I04. 돌진형: 아래쪽 콘 유도
- Related Files:
  - `app/src/logic/enemyStats.ts` :: `CHARGER`, `ChargerLock`(new), `clampToDownCone`(new), `earlyChargerStep`(new); modify
  - `app/src/entities/world.ts` :: `EnemyState`; modify
  - `app/src/entities/enemies.ts` :: `spawnShip`(상태 리터럴, charger 초기화), `updateEnemy`의 `case 'charger'`; modify
#### Details
- **`enemyStats.ts`**: import는 바꾸지 않는다. "2차 보스 전" 판정은 `enemies.ts`가 생성 시점에 한다.
- `CHARGER`를 바꾼다.
  ```ts
  export const CHARGER = {
    turnRadPerSec: 1.2,
    accel: 120,
    maxSpeedMul: 2.5,
    stopSteerAboveMarginPx: 30,
    /** until the 2nd boss: the heading stays within ±45° of straight down */
    earlyConeRad: Math.PI / 4,
    /** until the 2nd boss: stop steering this far above the player and keep the current line */
    earlyCommitAbovePx: 160,
    /** a released (dodged) charger turns back to straight down this fast */
    releaseTurnRadPerSec: 4,
  } as const;
  ```
- 새 타입·함수(`steerHeading` 아래):
  ```ts
  /** early charger lock: homing (steering), committed (straight line, close to the player), released (dodged: falls straight down) */
  export type ChargerLock = 'homing' | 'committed' | 'released';

  const DOWN = Math.PI / 2;

  /** Clamp a heading to within ±earlyConeRad of straight down. */
  export function clampToDownCone(heading: number): number {
    const off = Math.atan2(Math.sin(heading - DOWN), Math.cos(heading - DOWN));
    const c = CHARGER.earlyConeRad;
    return DOWN + Math.min(c, Math.max(-c, off));
  }

  /**
   * One frame of an early (before the 2nd boss) charger.
   * homing: the player outside the down cone → released; within earlyCommitAbovePx above the player → committed;
   * otherwise steer toward the player, clamped to the cone. committed: heading kept. released: turn back to straight down.
   */
  export function earlyChargerStep(
    heading: number,
    lock: ChargerLock,
    from: { x: number; y: number },
    to: { x: number; y: number },
    dtMs: number,
  ): { heading: number; lock: ChargerLock } {
    if (lock === 'released') return { heading: steerHeading(heading, DOWN, (CHARGER.releaseTurnRadPerSec * dtMs) / 1000), lock };
    if (lock === 'committed') return { heading, lock };
    const target = Math.atan2(to.y - from.y, to.x - from.x);
    const off = Math.atan2(Math.sin(target - DOWN), Math.cos(target - DOWN));
    if (Math.abs(off) > CHARGER.earlyConeRad) return earlyChargerStep(heading, 'released', from, to, dtMs);
    if (from.y >= to.y - CHARGER.earlyCommitAbovePx) return { heading, lock: 'committed' };
    return { heading: clampToDownCone(steerHeading(heading, target, (CHARGER.turnRadPerSec * dtMs) / 1000)), lock };
  }
  ```
  - 기체가 돌진형보다 위에 있으면 `off`가 ±90° 이상이라 '풀림'이 된다(위로 피함 = 회피).
  - 한 번 '풀림'·'확정'이 되면 다시 '유도'로 돌아가지 않는다.
- **`world.ts` `EnemyState`**: `speed` 아래에 추가한다.
  ```ts
  /** charger spawned before the 2nd boss: gentle down-cone homing state; null = the regular (late) homing */
  chargerLock: ChargerLock | null;
  ```
  - import: `import type { ChargerLock, DefenderShield, ShipKind } from '../logic/enemyStats';`
- **`enemies.ts`**:
  - import에 `clampToDownCone, earlyChargerStep`를 `../logic/enemyStats`에서, `beforeSecondBoss`를 `../logic/difficulty`에서 추가한다(이미 `difficulty` import가 있으면 거기에 합친다).
  - `spawnShip`의 `const state: EnemyState = { ... }` 리터럴에 `speed: 0,` 다음 줄로 `chargerLock: null,`을 넣는다. 풀링된 스프라이트가 이전 값을 물려받지 않게 하려는 것이다.
  - `else if (kind === 'charger') {` 블록:
    ```ts
    } else if (kind === 'charger') {
      const early = beforeSecondBoss(world.bossesDefeated(), world.bossAlive());
      state.chargerLock = early ? 'homing' : null;
      const aim = angleTo(enemy, world.player);
      state.heading = early ? clampToDownCone(aim) : aim;
      state.speed = d.enemySpeed * ENEMY_STATS.charger.speedMul;
      enemy.setVelocity(Math.cos(state.heading) * state.speed, Math.sin(state.heading) * state.speed);
      enemy.setRotation(state.heading - Math.PI / 2);
    }
    ```
  - `updateEnemy`의 `case 'charger'`:
    ```ts
    case 'charger': {
      if (st.chargerLock) {
        // before the 2nd boss: down-cone homing; a dodge (player outside the cone) releases it to fall straight down
        const r = earlyChargerStep(st.heading, st.chargerLock, enemy, world.player, dtMs);
        st.heading = r.heading;
        st.chargerLock = r.lock;
      } else if (enemy.y < world.player.y - CHARGER.stopSteerAboveMarginPx) {
        // from the 2nd boss on: weak homing until it reaches the player's height, then fly straight past
        st.heading = steerHeading(st.heading, angleTo(enemy, world.player), (CHARGER.turnRadPerSec * dtMs) / 1000);
      }
      const maxSpeed = d.enemySpeed * ENEMY_STATS.charger.speedMul * CHARGER.maxSpeedMul;
      st.speed = Math.min(maxSpeed, st.speed + (CHARGER.accel * dtMs) / 1000);
      enemy.setVelocity(Math.cos(st.heading) * st.speed, Math.sin(st.heading) * st.speed);
      enemy.setRotation(st.heading - Math.PI / 2); // texture points down
      break;
    }
    ```
  - 포격함 보스가 소환하는 돌진형(`bossA.ts`의 `spawnShip(world, 'charger', ...)`)도 같은 규칙을 따른다. 1차 보스는 "2차 보스 전"이라 완화 규칙이다. 따로 고치지 않는다.

### I05. 단위 테스트
- Related Files:
  - `app/test/logic/difficulty.test.ts` :: `describe('beforeSecondBoss')`(new); modify — import에 `beforeSecondBoss` 추가
    - `(0,false)`, `(0,true)`, `(1,false)` → true. `(1,true)`, `(2,false)`, `(2,true)`, `(5,false)` → false
  - `app/test/logic/sniper.test.ts` :: 기존 `sniperCapApplies` 테스트는 그대로 둔다(같은 결과여야 한다).
  - `app/test/logic/enemyStats.test.ts` :: `describe('early charger')`(new); modify — import에 `CHARGER, clampToDownCone, earlyChargerStep` 추가
    - `clampToDownCone(Math.PI / 2)` ≈ π/2. `clampToDownCone(0)`(오른쪽) ≈ π/4. `clampToDownCone(Math.PI)`(왼쪽) ≈ 3π/4. `clampToDownCone(-Math.PI / 2)`(위)는 π/4 또는 3π/4 중 하나다(`Math.abs(r - Math.PI / 2)` ≈ π/4로 검사).
    - 유도: `earlyChargerStep(Math.PI / 2, 'homing', {x:288,y:100}, {x:388,y:600}, 100)` → lock `'homing'`, heading은 π/2보다 작아진다(오른쪽 아래로 휨). 변화량 ≤ 0.12(1.2rad/s × 0.1s).
    - 콘 밖(옆으로 회피): `from {x:288,y:400}`, `to {x:20,y:500}`(약 70° 바깥) → lock `'released'`, heading은 π/2 쪽으로 최대 0.4(4rad/s × 0.1s) 이동한다. 예: 시작 heading 2.0 → 결과 ≈ 1.6.
    - 위로 회피: `from {x:288,y:400}`, `to {x:288,y:200}` → `'released'`
    - 확정: `from {x:288,y:450}`, `to {x:300,y:600}`(150px 위) → lock `'committed'`, heading 그대로다.
    - 확정 유지: `earlyChargerStep(1.3, 'committed', {x:0,y:0}, {x:500,y:-100}, 100)` → `{ heading: 1.3, lock: 'committed' }`
    - 풀림 유지: `earlyChargerStep(Math.PI / 2, 'released', ...)` → heading π/2, lock `'released'`
    - `CHARGER.earlyConeRad` ≈ π/4, `CHARGER.earlyCommitAbovePx === 160`

### I06. e2e
- Related Files:
  - `app/e2e/sniper.mjs` :: 77~101행 "after boss 1 ... four edges" 블록; modify
  - `app/e2e/enemies.mjs` :: charger 구간(122행~); modify
#### Details
- **sniper.mjs**
  - 77행 주석 `// after the first boss: ...` → `// from the 2nd boss on: laser snipers enter from any edge and aim at the ship`
  - 83행 `s.run.bossesDefeated = 1;` → `s.run.bossesDefeated = 2;`(보스 없음 → 2차 보스 이후)
  - 97행 체크 이름 `'after boss 1, laser snipers come from all four edges and telegraph at the ship'` → `'from boss 2 on, laser snipers come from all four edges and telegraph at the ship'`. 좌표 기대값은 그대로다.
  - **새 체크**(96행 `bossesDefeated = 0` 복원 다음): 1차 보스 처치 후·2차 보스 전에는 `r = 0.9`(아래)를 줘도 위에서 나온다.
    ```js
    await setup();
    await t.page.evaluate(async () => {
      const s = window.__SKY_GAME__.scene.getScene('Game');
      s.run.bossesDefeated = 1; // boss 1 down, boss 2 not here yet
      const orig = Math.random; const seq = [0.5, 0.9, 0.9]; let i = 0;
      Math.random = () => (i < seq.length ? seq[i++] : orig());
      const mod = await import('/src/entities/enemies.ts');
      window.__sn = mod.spawnShip(s.world, 'sniper');
      Math.random = orig;
      return 1;
    });
    await t.sleep(1000);
    const early = await t.game((s) => ({ side: window.__sn.getData('state').sniper.side, y: Math.round(window.__sn.y) }));
    await t.game((s) => { s.run.bossesDefeated = 0; return 1; });
    t.check('before boss 2, laser snipers come from the top only', early.side === 'top' && early.y === 24, early);
    ```
    - `setup()`은 이 파일에 이미 있는 헬퍼다(79행 루프에서 쓰는 것과 같다).
- **enemies.mjs**
  - 기존 "charger homes in and rams" 체크(141행)는 그대로 통과해야 한다. 돌진형 (60,200) → 기체 (240,600)은 수직 기준 약 24°라 콘 안이고, 160px 위에서 '확정'된 뒤 그대로 부딪힌다.
  - **새 체크**: "charger shot down" 체크(154행) 다음, fps 체크 앞에 추가한다. 피하면 따라오지 않는다.
    ```js
    // before boss 2: a charger that has committed keeps its line when the player sidesteps
    const r3 = await t.page.evaluate(async () => {
      const s = window.__SKY_GAME__.scene.getScene('Game');
      const mod = await import('/src/entities/enemies.ts');
      s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
      s.run.nextFireAtMs = 1e12;
      s.run.health = { ...s.run.health, hp: 3, invincibleUntilMs: 1e12, shield: false };
      s.player.setPosition(288, 650);
      window.__ch = mod.spawnShip(s.world, 'charger', { x: 288, y: 300 });
      return { lock: window.__ch.getData('state').chargerLock };
    });
    await t.sleep(700); // reaches 160px above the player → committed
    const c1 = await t.game((s) => { const st = window.__ch.getData('state'); s.player.setPosition(120, 650); return { lock: st.chargerLock, x: window.__ch.x }; });
    await t.sleep(500);
    const c2 = await t.game(() => ({ lock: window.__ch.getData('state').chargerLock, x: window.__ch.x }));
    t.check('early charger: down-cone homing, keeps its line after a dodge',
      r3.lock === 'homing' && c1.lock === 'committed' && c2.lock === 'committed' && Math.abs(c2.x - c1.x) < 4, { r3, c1, c2 });
    // from boss 2 on: regular homing (no lock)
    const late = await t.page.evaluate(async () => {
      const s = window.__SKY_GAME__.scene.getScene('Game');
      const mod = await import('/src/entities/enemies.ts');
      s.run.bossesDefeated = 2;
      const e = mod.spawnShip(s.world, 'charger', { x: 288, y: 100 });
      s.run.bossesDefeated = 0;
      const lock = e.getData('state').chargerLock;
      e.disableBody(true, true);
      return lock;
    });
    t.check('late charger uses the regular homing', late === null, late);
    ```
    - 이후 fps 체크는 자동 사격 여부와 무관하므로 사격을 다시 켜지 않아도 된다.
    - 700ms 동안 돌진형은 y 300 → 약 490 이상 내려온다(`elapsedMs = 40000` 부근 압박 기준 속도 ≈ 200px/s + 가속). 그래서 '확정'(y ≥ 650 - 160 = 490)에 들어간다. 아직 '확정'이 아니면(`c1.lock === 'homing'`) 대기를 900ms로 늘린다.

### I07. README
- Related Files:
  - `README.md` :: `## 게임 규칙`의 `적 5종`; modify
#### Details
- 돌진형 줄: `- 돌진형(30초~): 좌·우 상단에서 약하게 따라오며 돌진, 부딪히면 체력 −1` → `- 돌진형(30초~): 좌·우 상단에서 약하게 따라오며 돌진, 부딪히면 체력 −1. 2차 보스가 나오기 전에는 아래 방향(±45°)으로만 휘고, 옆·위로 피하면 그대로 아래로 떨어짐`
- 저격형 줄: `1차 보스를 잡은 뒤에는 위·왼쪽·오른쪽·아래 사방에서 나타나 기체를 조준.` → `2차 보스가 나오기 전에는 위에서만, 2차 보스가 나타난 뒤에는 위·왼쪽·오른쪽·아래 사방에서 나타나 기체를 조준.`

## Acceptance Criteria
- [ ] 1차 보스를 잡은 뒤에도 2차 보스가 나오기 전까지 저격형은 위에서만 나온다. 2차 보스가 나타나면 사방에서 나온다.
- [ ] 2차 보스 전 돌진형은 아래 방향(±45°)으로만 휘고, 기체가 옆·위로 크게 피하면 아래로 떨어진다. 가까이(160px) 오면 그 직선 그대로 지나간다.
- [ ] 2차 보스가 나타난 뒤 생성된 돌진형은 지금과 같다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs sniper enemies boss-gunship` — PASS

## Commit Message
```text
feat(early): top-only snipers and gentle down-cone chargers until the 2nd boss

Plan: 2026-12-07-early-ease
Phase: P01-early-ease
Task: T02-early-sniper-charger

- beforeSecondBoss() shared by the sniper cap, sniper sides and charger homing; World.bossAlive()
- snipers enter from any edge only once the 2nd boss appears
- early chargers steer within 45 deg of straight down, fall straight when dodged, keep their line 160px above the ship
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 2c9a5ec
