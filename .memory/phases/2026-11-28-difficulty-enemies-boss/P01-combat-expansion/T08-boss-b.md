# Task: T08 보스 B「요새」 + 주기별 교대·강화

## Status: pending

## Goal
홀수 주기(2주기 = 255초, 4주기 …)에 등장하는 보스 B「요새」(예고 후 넓은 영역 공격형)를 구현한다. P1 세로 레이저 2줄, P2 + 지뢰 3개 동시·방어형 소환, Final 십자 레이저 + 느린 유도탄 + 저격형 소환. 또한 주기가 오를수록 두 보스의 공격 간격이 짧아지게 해 "더 강하게 재등장"을 완성한다.

## Decision Summary
- D11(2종 교대: cycle 짝수 A, 홀수 B), D12 보스 B 패턴, D03(주기마다 보스 체력 ×(1+0.5c) — T07 구현됨).
- **[이 Task 결정] 공격 간격 강화**: 두 보스의 모든 패턴 간격에 `bossIntervalFactor(cycle) = 1 / (1 + 0.15 * cycle)` 를 곱한다(2주기 약 13% 빨라짐).
- 레이저·예고선·지뢰는 T05/T06 의 `HazardLayer`·`spawnMines` 재사용.

## Implementation

### I01. 패턴 보조 규칙(순수)

- Related Files:
  - `app/src/logic/boss.ts` :: `bossIntervalFactor`, `pickSecondColumn`, `BOSS_B_LASER`; modify

#### Details
- ```ts
  export function bossIntervalFactor(cycle: number): number; // 1 / (1 + 0.15 * max(0, cycle))
  export const BOSS_B_LASER = { telegraphMs: 700, beamMs: 400, halfWidth: 12, minColumnGap: 80, minX: 40, maxX: 440 } as const;
  /** second column x at least minColumnGap away from firstX; `rand` called up to 5 times */
  export function pickSecondColumn(rand: () => number, firstX: number): number;
  ```
- `pickSecondColumn`: 최대 5회 `x = 40 + rand() * 400`, `|x - firstX| >= 80` 이면 반환. 실패 시 `firstX + 120` 이 440 이하면 그 값, 아니면 `firstX - 120`(40 이상으로 clamp).

### I02. HazardLayer — 빔 취소 조건

- Related Files:
  - `app/src/entities/hazards.ts` :: `addBeam(seg, halfWidth, fromMs, untilMs, color?, alive?)`; modify

#### Details
- `Beam` 에 `alive?: () => boolean` 추가. `update` 정리 단계에서 `nowMs < fromMs && alive && !alive()` 인 빔(아직 발사 전인데 주인이 죽음)은 제거. 이미 켜진 빔은 끝까지 유지.
- 기존 호출(T05 저격형)은 인자 생략 → 동작 동일.

### I03. 유도탄

- Related Files:
  - `app/src/entities/world.ts` :: `EnemyBulletSpec.size` 에 `'missile'`, `EnemyBulletSpec.homing?: { durationMs: number; turnRadPerSec: number }`; modify
  - `app/src/config/keys.ts` :: `TextureKeys.EnemyMissile = 'bullet-enemy-missile'`; modify
  - `app/src/scenes/BootScene.ts` :: 미사일 텍스처 10×18(`fillStyle(0xff7043)` `fillTriangle(5,18, 0,4, 10,4)`; `fillStyle(0xffffff)` `fillRect(3,0,4,5)`); modify
  - `app/src/scenes/GameScene.ts` :: `fireEnemyBullet`, `updateHomingBullets`; modify

#### Details
- `fireEnemyBullet`: size `'missile'` → 텍스처 `EnemyMissile`, 몸체 `setCircle(5, 0, 4)`, `setRotation(angleRad - π/2)`. **모든 발사에서** `bullet.setData('homing', spec.homing ? { untilMs: now + durationMs, turnRadPerSec, heading: angleRad, speed: spec.speed } : null)` (풀 재사용 함정: 일반 탄이 이전 유도 데이터를 물려받지 않게 반드시 null 로 덮어씀), 일반 탄은 `setRotation(0)`.
- `updateHomingBullets(dt)`(update 에서 적 업데이트 뒤 호출): 활성 탄 중 `homing` 이 있고 `now < untilMs` 이면 `heading = steerHeading(heading, angleTo(player), turnRadPerSec * dt / 1000)`(T04 `enemyStats.ts`), 속도·회전 갱신. 기간이 끝나면 마지막 방향으로 직진(데이터 유지, 조향만 중단).

### I04. 보스 B 패턴

- Related Files:
  - `app/src/entities/bossB.ts` :: `updateBossB`; new
  - `app/src/entities/boss.ts` :: `alive` 필드, `update` 의 `'B'` 분기, `destroy` 에서 `alive = false`; modify
  - `app/src/entities/bossA.ts` :: 간격에 `bossIntervalFactor(boss.cycle)` 적용; modify

#### Details
- `Boss.alive: boolean`(생성 true, destroy 시 false). `update` switch: `'A'` → `updateBossA`, `'B'` → `updateBossB`(T07 의 default 대체 삭제).
- 공통 타이머 헬퍼는 T07 `due(key, intervalMs)` 를 `boss.ts` 의 메서드 `boss.due(key, intervalMs, nowMs)` 로 옮겨 A·B 공유하고, 내부에서 `intervalMs * bossIntervalFactor(this.cycle)` 적용.
- `BOSS_B` 상수:
  ```ts
  const BOSS_B = {
    driftMinX: 140, driftMaxX: 340, driftSpeed: 30,
    columnsMs: 3000, minesMs: 4000, minesCount: 3, summonDefenderMs: 7000,
    crossMs: 3500, missileMs: 1800, missileSpeed: 150, missileHomingMs: 3000, missileTurnRadPerSec: 1.5,
    summonSniperMs: 6000,
  } as const;
  ```
- 이동: x 를 `driftSpeed` 로 140~340 왕복(y 120 고정).
- 레이저 예약 헬퍼 `laser(seg)`: `alive = () => boss.alive`; `hazards.addTelegraph(seg, now + 700, alive)`; `hazards.addBeam(seg, 12, now + 700, now + 1100, undefined, alive)`.
- P1: `due('columns', 3000)` → `x1 = player.x`, `x2 = pickSecondColumn(Math.random, x1)`; 각각 `laser({ x1: x, y1: 0, x2: x, y2: GAME_HEIGHT })`.
- P2: columns + `due('mines', 4000)` → `spawnMines(world, 3)` + `due('summon', 7000)` → `spawnShip(world, 'defender', { x: boss.x, y: boss.y + 40 })`.
- FINAL: `due('cross', 3500)` → `laser` 가로 `{0, player.y, GAME_WIDTH, player.y}` + 세로 `{player.x, 0, player.x, GAME_HEIGHT}` / `due('missile', 1800)` → `fireEnemyBullet({ x: boss.x, y: boss.y + 30, angleRad: angleTo(player), speed: 150, size: 'missile', homing: { durationMs: 3000, turnRadPerSec: 1.5 } })` / `due('summon', 6000)` → `spawnShip(world, 'sniper')`(저격형은 자체 위치 규칙 사용, `at` 생략).
- 보스가 죽으면 `alive=false` → 발사 전 예고선·예약 빔 즉시 취소(I02).

### I05. 테스트

- Related Files:
  - `app/test/logic/boss.test.ts` :: 케이스 추가; modify

#### Details
- `bossIntervalFactor(0)=1`, `(1)≈0.8696`, `(-1)=1`
- `pickSecondColumn`: rand 시퀀스 `[0.5]`(x=240) 와 first 100 → 240; first 240, 시퀀스 항상 0.5 → 5회 실패 후 360; first 400, 항상 0.9(x=400) → 280

## Acceptance Criteria
- [ ] 2주기 75초(255초)에 '요새' 등장: 세로 레이저 2줄(하나는 플레이어 열) 예고 0.7초 후 발사
- [ ] PHASE 2: 지뢰 3개 경고·방어형 소환 추가 / FINAL: 십자 레이저 + 느리게 따라오는 미사일 + 저격형 소환
- [ ] 보스가 죽으면 대기 중이던 예고선·빔이 바로 사라짐
- [ ] 3주기(435초) 보스 A 재등장 시 체력 700, 공격이 1주기보다 빠름
- [ ] 미사일이 3초간 따라오다 직진, 일반 탄은 따라오지 않음(풀 재사용 확인)
- [ ] 테스트·타입 검사·빌드 통과, Final 중 60 FPS

## Validation
- `npm --prefix app test` / `npm --prefix app run typecheck` / `npm --prefix app run build`
- 브라우저: `s.run.elapsedMs = 254000` → 보스 B 확인(1주기 보스를 이미 처치했거나 없다고 가정: 필요하면 `s.boss` 처치 후 이동), `s.boss.health.hp` 를 조절해 P2/FINAL 관찰

## Commit Message
```text
feat(boss): add the fortress boss and per-cycle boss escalation

Plan: 2026-11-28-difficulty-enemies-boss
Phase: P01-combat-expansion
Task: T08-boss-b

- add fortress patterns: column lasers, mine volleys, cross sweeps, homing missiles
- summon defenders and snipers; cancel pending lasers when the boss dies
- alternate bosses by cycle and shorten attack intervals each cycle
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
