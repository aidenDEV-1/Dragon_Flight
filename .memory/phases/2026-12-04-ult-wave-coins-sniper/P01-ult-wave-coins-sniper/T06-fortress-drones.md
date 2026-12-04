# Task: T06 요새(2차 보스) 저격 모브 · 통합 검증

## Status: done

## Goal
2차 보스 **요새**(BossKind `B`) 주변에 작은 저격 모브(`drone`)가 붙어 따라다니며, 기체를 향해 **조준선 없이** 살짝 큰 자홍색 총알을 한 발씩 일직선으로 쏜다.
- **수:** 처음에 2마리가 생기고, 보스가 살아 있는 동안 8초마다 1마리씩 늘어난다(최대 6).
- **발사:** 모브마다 4초 간격이고, 생성 순서(슬롯)에 따라 시작 시각이 엇갈린다.
- **처치:** 죽일 수 있다(처치 수 +1, 코인 1개, 궁극기 충전).
- **보스가 죽으면:** 모브도 함께 사라진다(처치 인정 없음).
- **기존 패턴 대체:** 요새 FINAL의 "6초마다 저격형 소환"을 없앤다.

마지막으로 e2e 12개 스위트를 모두 돌려 이 계획(T01~T06)을 마무리한다.

## Decision Summary
- D09(사용자 답변 정리):
  - "죽일 수 있고, 안 죽이면 8초 뒤 계속 추가 생성"
  - "엇갈려 쏘되 일직선, 조준선 없이 살짝 큰 총알 한 발"
  - "요새 FINAL의 저격형 소환은 모브로 대체"
  - 색은 모브와 총알 모두 자홍(`#e040fb`)이다. 모브가 쏜 총알임을 색으로 알린다.
- 자동 확정 값:
  - 최대 6마리, 슬롯 6개(보스 기준 오프셋)
  - 발사 간격 4초(두 마리면 화면 전체로 약 2초마다 한 발 = 레이저 저격형 간격)
  - 첫 발 = 생성 + 1.2초 + 슬롯 × 0.667초
  - 탄속 330px/s(조준선이 없으므로 저격형 900px/s보다 느리게)
  - 체력 배율 2
  - 8초 간격은 `boss.due`의 주기 가속(`bossIntervalFactor`)을 쓰지 않고 정확히 8초로 둔다.
- **구조:** `drone`을 `ShipKind`에 추가해 기존 적 파이프라인을 그대로 쓴다(`enemies` 그룹, 플레이어 탄 overlap, `killEnemy`, 펫 유도탄, 궁극기).
  - **스폰 무작위에는 넣지 않는다:** 자연 스폰 무작위(`EnemyKind`, `kindWeights`, `unlockedKinds`)에는 넣지 않는다. `EnemyKind`는 바꾸지 않는다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/drones.ts` :: `DRONE`, `freeDroneSlot`, `droneFirstShotAt`; new (Phaser import 금지)
  - `app/src/logic/enemyStats.ts` :: `ShipKind`, `ENEMY_STATS`; modify
  - `app/src/logic/coins.ts` :: `coinsForKill`; modify
#### Details
- `drones.ts`:
  ```ts
  // Pure rules: must not import phaser.

  export const DRONE = {
    initialCount: 2,
    spawnIntervalMs: 8000,
    maxCount: 6,
    fireIntervalMs: 4000,
    firstShotDelayMs: 1200,
    /** per-slot offset of the first shot so drones fire alternately */
    staggerMs: 667,
    bulletSpeed: 330,
    /** how fast a drone catches up with its slot (fraction per second, clamped to 1 per frame) */
    followPerSec: 8,
    /** offsets from the fortress centre (140x80 texture); fortress drifts x 140..340 so every slot stays on screen */
    slots: [
      { x: -95, y: -10 },
      { x: 95, y: -10 },
      { x: -70, y: 45 },
      { x: 70, y: 45 },
      { x: -125, y: 35 },
      { x: 125, y: 35 },
    ],
  } as const;

  /** Lowest slot index not in `used` (null when all DRONE.maxCount slots are taken). */
  export function freeDroneSlot(used: readonly number[]): number | null {
    for (let i = 0; i < DRONE.maxCount; i += 1) if (!used.includes(i)) return i;
    return null;
  }

  export function droneFirstShotAt(spawnMs: number, slot: number): number {
    return spawnMs + DRONE.firstShotDelayMs + slot * DRONE.staggerMs;
  }
  ```
- `enemyStats.ts`:
  - `export type ShipKind = Exclude<EnemyKind, 'mine'> | 'drone';` 주석은 `/** Kinds that are physics sprites (mines are hazard zones, not ships). 'drone' is boss-summoned only (never in the random spawn table). */`로 바꾼다.
  - `ENEMY_STATS`에 `drone: { hpMul: 2, speedMul: 0 },`를 추가한다.
- `coins.ts` `coinsForKill`: `case 'sniper': return 0;` 근처에 `case 'drone': return 1;`를 추가한다.
- **타입 점검:** `npm --prefix app run build`(tsc)가 `Record<ShipKind, ...>`와 `switch (kind)`의 누락을 알려준다. `grep -rn "ShipKind\|SpawnableShip" app/src`로 모든 사용처를 확인하고 `drone`을 처리한다(아래 I02의 `TEXTURES`, `defaultPosition` 포함).

### I02. 엔티티
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys`; modify — `EnemyDrone: 'enemy-drone'`, `EnemyBulletDrone: 'bullet-enemy-drone'`
  - `app/src/scenes/BootScene.ts` :: `TEXTURES`; modify
  - `app/src/entities/world.ts` :: `DroneState`(신규), `EnemyState.drone`, `EnemyBulletSpec.size`; modify
  - `app/src/entities/enemies.ts` :: `TEXTURES`, `defaultPosition`, `spawnShip`, `updateEnemy`; modify
  - `app/src/entities/drones.ts` :: `spawnDrones`, `updateDrone`; new
  - `app/src/scenes/GameScene.ts` :: `fireEnemyBullet`, `onBossDefeated`; modify
#### Details
- 텍스처(`TEXTURES` 배열, `EnemySniper` 항목 다음):
  ```ts
  {
    // fortress drone: small magenta hexagon, barrel points down (rotate by aim - π/2)
    key: TextureKeys.EnemyDrone,
    width: 18,
    height: 18,
    draw: (g) => {
      const hex = (r: number) =>
        Array.from({ length: 6 }, (_, i) => {
          const a = -Math.PI / 2 + (i * Math.PI) / 3;
          return { x: 9 + Math.cos(a) * r, y: 8 + Math.sin(a) * r };
        });
      g.fillStyle(0x4a148c);
      g.fillPoints(hex(7.5), true);
      g.fillStyle(0xe040fb);
      g.fillPoints(hex(5), true);
      g.fillStyle(0xf3e5f5);
      g.fillRect(7.5, 10, 3, 8);
      g.fillStyle(0xffffff);
      g.fillCircle(9, 8, 2);
    },
  },
  {
    // drone shot: slightly larger magenta orb so players know a drone fired it
    key: TextureKeys.EnemyBulletDrone,
    width: 12,
    height: 12,
    draw: (g) => {
      g.fillStyle(0xe040fb, 0.35);
      g.fillCircle(6, 6, 6);
      g.fillStyle(0xe040fb);
      g.fillCircle(6, 6, 4.5);
      g.fillStyle(0xffffff);
      g.fillCircle(6, 6, 2);
    },
  },
  ```
- `world.ts`:
  ```ts
  export interface DroneState {
    slot: number;
    /** the fortress sprite; inactive after the boss is destroyed */
    anchor: { readonly x: number; readonly y: number; readonly active: boolean };
  }
  ```
  - `EnemyState`에 `drone: DroneState | null;` 필드를 추가한다(`sniper` 다음).
  - `EnemyBulletSpec.size`: `'small' | 'large' | 'missile' | 'drone'`
- `enemies.ts`:
  - `TEXTURES`에 `drone: TextureKeys.EnemyDrone`를 추가한다.
  - `defaultPosition`에 `case 'drone': return { x: GAME_WIDTH / 2, y: 100 }; // always spawned with an explicit position`을 추가한다.
  - `spawnShip`의 `state` 초기화에 `drone: null,`을 추가한다.
  - 종류별 분기 `else if (kind === 'sniper') { initSniper(...) }` 다음, 마지막 `else`(defender) **앞**에 `else if (kind === 'drone') { enemy.setVelocity(0, 0); }`를 넣는다. 마지막 else가 defender 전용이므로, 이 순서를 지키지 않으면 drone이 방어막을 받는다.
  - `updateEnemy` switch에 `case 'drone': updateDrone(world, enemy, dtMs); break;`를 추가한다.
- `entities/drones.ts`(신규):
  ```ts
  import type { Boss } from './boss';
  import { spawnShip } from './enemies';
  import { DRONE, droneFirstShotAt, freeDroneSlot } from '../logic/drones';
  import { angleTo, getEnemyState, Sprite, World } from './world';

  function activeDrones(world: World): Sprite[] {
    return (world.enemies.getChildren() as Sprite[]).filter((e) => e.active && getEnemyState(e).kind === 'drone');
  }

  /** Adds up to `count` drones in free slots around the fortress. */
  export function spawnDrones(world: World, boss: Boss, count: number): void {
    const now = world.now();
    for (let i = 0; i < count; i += 1) {
      const slot = freeDroneSlot(activeDrones(world).map((e) => getEnemyState(e).drone?.slot ?? -1));
      if (slot === null) return;
      const off = DRONE.slots[slot];
      const e = spawnShip(world, 'drone', { x: boss.sprite.x + off.x, y: boss.sprite.y + off.y });
      if (!e) return;
      const st = getEnemyState(e);
      st.drone = { slot, anchor: boss.sprite };
      st.nextFireAtMs = droneFirstShotAt(now, slot);
    }
  }

  export function updateDrone(world: World, enemy: Sprite, dtMs: number): void {
    const st = getEnemyState(enemy);
    const d = st.drone;
    if (!d) return;
    if (!d.anchor.active) {
      enemy.disableBody(true, true); // boss gone: vanish without kill credit
      return;
    }
    const off = DRONE.slots[d.slot];
    const k = Math.min(1, (DRONE.followPerSec * dtMs) / 1000);
    enemy.setPosition(enemy.x + (d.anchor.x + off.x - enemy.x) * k, enemy.y + (d.anchor.y + off.y - enemy.y) * k);
    const aim = angleTo(enemy, world.player);
    enemy.setRotation(aim - Math.PI / 2);
    const now = world.now();
    if (now >= st.nextFireAtMs) {
      world.fireEnemyBullet({ x: enemy.x, y: enemy.y, angleRad: aim, speed: DRONE.bulletSpeed, size: 'drone' });
      st.nextFireAtMs = now + DRONE.fireIntervalMs;
    }
  }
  ```
  - **순환 import 주의:** `drones.ts`는 `enemies.ts`의 `spawnShip`을 import하고, `enemies.ts`는 `drones.ts`의 `updateDrone`을 import한다. 두 import 모두 함수 안에서만 쓰이고 모듈 로드 시점에는 실행되지 않으므로 ES 모듈에서 안전하다(기존 `bossB.ts` ↔ `enemies.ts`와 같은 패턴). 빌드나 런타임에 문제가 생기면 `updateDrone`을 `enemies.ts` 안으로 옮긴다.
- `GameScene.fireEnemyBullet`: `missile` 분기 다음, 마지막 else 앞에 추가한다.
  ```ts
  } else if (spec.size === 'drone') {
    bullet.setTexture(TextureKeys.EnemyBulletDrone).setRotation(0);
    body.setCircle(5, 1, 1);
  ```
- `GameScene.onBossDefeated`: `this.boss.destroy();` **앞**에 추가한다. `updateDrone`의 anchor 검사는 다음 프레임에 하므로, 같은 프레임에 즉시 정리하기 위해서다.
  ```ts
  // fortress drones leave with their boss (no kill credit, no coins)
  for (const e of this.enemies.getChildren() as Sprite[]) {
    if (e.active && getEnemyState(e).kind === 'drone') e.disableBody(true, true);
  }
  ```

### I03. 요새 패턴
- Related Files:
  - `app/src/entities/boss.ts` :: `Boss` 클래스 필드; modify — `/** fortress drones: next spawn time (null until the first wave) */ nextDroneAtMs: number | null = null;`
  - `app/src/entities/bossB.ts` :: `BOSS_B`, `updateBossB`; modify
#### Details
- `BOSS_B`에서 `summonSniperMs: 6000,`을 삭제한다.
- FINAL 블록의 다음 두 줄을 삭제한다(D09: 모브로 대체).
  ```ts
  // snipers use their own entry positions
  if (boss.due('summon', BOSS_B.summonSniperMs, now)) spawnShip(world, 'sniper');
  ```
  - `spawnShip` import는 P2의 defender 소환이 계속 쓰므로 유지한다.
- `updateBossB` 본문의 drift 처리 다음(모든 phase 공통)에 추가한다.
  ```ts
  // sniper drones: 2 at the start, then +1 every 8s while the fortress lives (max 6, exact 8s — not cycle-scaled)
  if (boss.nextDroneAtMs === null) {
    spawnDrones(world, boss, DRONE.initialCount);
    boss.nextDroneAtMs = now + DRONE.spawnIntervalMs;
  } else if (now >= boss.nextDroneAtMs) {
    spawnDrones(world, boss, 1);
    boss.nextDroneAtMs = now + DRONE.spawnIntervalMs;
  }
  ```
  - `updateBossB`는 보스 등장(entering)이 끝난 뒤에만 호출된다(`Boss.update`에서 entering 중에는 패턴을 건너뜀). 실행 전에 `app/src/entities/boss.ts`의 `update`를 읽어 확인한다. 등장 중에도 호출된다면 블록을 `if (!boss.isEntering(now)) { ... }`로 감싼다.
  - import: `import { spawnDrones } from './drones';`, `import { DRONE } from '../logic/drones';`

### I04. 테스트 · e2e · 문서
- Related Files:
  - `app/test/logic/drones.test.ts`; new
    - `freeDroneSlot([])` → 0, `([0])` → 1, `([1, 0, 2])` → 3, `([0,1,2,3,4,5])` → null
    - `droneFirstShotAt(1000, 0)` → 2200, `(1000, 3)` → 4201
    - `DRONE.slots.length === DRONE.maxCount`
    - 모든 슬롯이 화면 안에 있다: x 140..340 범위의 보스 기준으로 `140 + s.x ≥ 0`이고 `340 + s.x ≤ 480`.
  - `app/test/logic/coins.test.ts`; modify — `coinsForKill('drone', 0.99) === 1` 케이스를 추가한다(파일의 기존 표 형식을 따른다).
  - `app/e2e/boss-fortress.mjs`; modify
    1. `t.check('P1: two column lasers telegraphed', ...)` **바로 다음**에 추가한다.
       ```js
       // drones: two beside the fortress at the start, magenta straight shots without telegraphs
       const drones = () => t.game((s) => s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'drone').map((e) => ({ slot: e.getData('state').drone.slot, dx: Math.round(e.x - s.boss.sprite.x) })));
       const d0 = await drones();
       t.check('fortress: two drones beside the boss', d0.length === 2 && d0.some((d) => d.dx < 0) && d0.some((d) => d.dx > 0), d0);
       let ds = [];
       for (let i = 0; i < 30 && ds.length === 0; i++) {
         ds = await t.game((s) => s.enemyBullets.getChildren().filter((b) => b.active && b.texture.key === 'bullet-enemy-drone').map((b) => ({ v: Math.round(Math.hypot(b.body.velocity.x, b.body.velocity.y)), homing: b.getData('homing') })));
         if (ds.length === 0) await t.sleep(100);
       }
       t.check('drones fire single magenta shots, straight', ds.length >= 1 && ds.every((b) => Math.abs(b.v - 330) <= 2 && b.homing === null), ds);
       await t.game((s) => { s.boss.nextDroneAtMs = s.run.elapsedMs; return 1; });
       await t.sleep(100);
       const d1 = await drones();
       t.check('fortress adds a drone when its 8s timer is due', d1.length === 3, d1);
       for (let i = 0; i < 5; i++) { await t.game((s) => { s.boss.nextDroneAtMs = s.run.elapsedMs; return 1; }); await t.sleep(60); }
       const d2 = await drones();
       const kill = await t.game((s) => { const k0 = s.run.kills; const e = s.enemies.getChildren().find((x) => x.active && x.getData('state').kind === 'drone'); s.killEnemy(e); return { k0, k1: s.run.kills }; });
       const d3 = await drones();
       t.check('drones cap at 6 and can be killed', d2.length === 6 && kill.k1 === kill.k0 + 1 && d3.length === 5, { n2: d2.length, kill, n3: d3.length });
       await t.page.screenshot({ path: `${OUT}/boss-fortress-drones.png` });
       ```
       - 이 시점(보스 소환 후 약 3.8초)의 모브 첫 발은 생성(약 2초) + 1.2초 = 약 3.2초에 나간다. 폴링(최대 3초)으로 타이밍 흔들림을 흡수한다.
    2. FINAL 체크(`const fin = ...`)의 반환 객체에 `snipers: s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'sniper').length`를 추가하고, 조건에 `&& fin.snipers === 0`을 추가한다. 이름은 `'FINAL: cross lasers + homing missile, no sniper summons'`다.
    3. 파일의 "boss death cancels pending telegraphs/beams" 체크의 `cancel` 객체에 `drones: s.enemies.getChildren().filter((e) => e.active && e.getData('state').kind === 'drone').length`를 추가하고, 조건에 `&& cancel.drones === 0`을 추가한다. 이름은 `'boss death cancels pending telegraphs/beams and removes drones'`다.
    - 1행 주석에 `, sniper drones`를 추가한다.
  - `README.md` :: `## 게임 규칙` 보스 2종 줄; modify — `요새: 작은 저격 모브(처음 2마리, 8초마다 +1, 최대 6)가 붙어 자홍색 총알을 조준선 없이 일직선으로 쏨. 모브는 처치 가능(코인 1), 요새가 죽으면 함께 사라짐`을 보스 설명에 추가한다. 요새 FINAL의 저격형 소환 언급이 있으면 삭제한다(`grep -n "요새" README.md`).

### I05. 통합 검증
- e2e 12개 스위트를 모두 돌려 T01~T06을 함께 확인한다.
- 특히 `combat`의 통합 스트레스(Lv21 + FINAL)와 `boss-fortress` fps(≥ 55)를 확인한다. 모브 6마리와 자홍 탄이 더해진 상태다.
- combat의 "2 unlock schedule"은 가끔 무작위로 실패하는 기존 문제다. 실패하면 다시 돌려 확인하고 보고한다.

## Acceptance Criteria
- [ ] 요새 등장 직후 양옆에 모브 2마리가 붙어 따라다니고, 8초마다 1마리씩 늘어난다(최대 6).
- [ ] 모브는 엇갈린 타이밍으로 4초마다 자홍색 총알 한 발을 조준선 없이 기체 방향으로 일직선 발사한다.
- [ ] 모브는 탄·펫·궁극기로 처치할 수 있고(처치 +1, 코인 1), 보스가 죽으면 처치 인정 없이 함께 사라진다.
- [ ] 요새 FINAL에서 저격형이 소환되지 않는다.
- [ ] `npm --prefix app run e2e` 12개 스위트 모두 PASS, FPS 기준 유지.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `npm --prefix app run e2e` — `all suites passed`

## Commit Message
```text
feat(boss): give the fortress killable sniper drones

Plan: 2026-12-04-ult-wave-coins-sniper
Phase: P01-ult-wave-coins-sniper
Task: T06-fortress-drones

- two drones at the start, +1 every 8s (max 6); they follow the fortress and fire magenta shots every 4s, staggered, no telegraph
- drones are a boss-only ship kind: killable (+1 kill, 1 coin), removed with the boss
- the fortress FINAL no longer summons snipers
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: b144ccd
