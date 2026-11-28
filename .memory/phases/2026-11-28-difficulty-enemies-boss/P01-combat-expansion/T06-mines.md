# Task: T06 지뢰형

## Status: pending

## Goal
맵 일부 원형 구역(반지름 50px)에 빨간 경고를 1초 깜빡인 뒤 지뢰가 생성(폭발)되고, 그 순간 플레이어가 구역 안이면 체력 −1 이 되게 한다. 120초부터 등장하며, 압박이 높을수록 여러 개가 동시에, 플레이어 근처에 더 자주 생긴다. 이 Task 로 적 5종이 모두 구현되므로 GameScene 의 임시 `IMPLEMENTED_KINDS` 필터를 삭제한다.

## Decision Summary
- D10: 경고 1초 → 일회성, 구역 안이면 체력 −1, 처치 대상 아님(처치 수 없음), 위치 무작위 + 압박에 따라 근처 비율 증가, 높은 압박에서 다중 생성.
- D16: 궁극기는 지뢰 경고를 지우지 않음.
- 지뢰는 물리 스프라이트가 아니라 T05 의 `HazardLayer` 에 추가하는 위험 구역이다(풀·충돌 그룹 불필요).

## Implementation

### I01. 지뢰 규칙(순수)

- Related Files:
  - `app/src/logic/mines.ts` :: `MINE`, `mineCount`, `nearPlayerChance`, `placeMine`; new

#### Details
- ```ts
  // Pure: must not import phaser.
  export const MINE = {
    radius: 50, warnMs: 1000, nearPlayerPx: 90,
    minX: 40, maxX: 440, minY: 120, maxY: 740,   // keep zones inside the 480x800 field, below the HUD
    flashMs: 200,
  } as const;
  export function mineCount(pressure: number): number;        // min(3, 1 + floor(max(0, p - 2) / 1.2))
  export function nearPlayerChance(pressure: number): number; // min(0.7, 0.15 * max(0, p))
  /** `rand` is called 3 times in order: near-roll, x-roll, y-roll. */
  export function placeMine(rand: () => number, player: { x: number; y: number }, pressure: number): { x: number; y: number };
  ```
- `placeMine`: `rand() < nearPlayerChance(p)` 이면 `x = player.x + (rand() * 2 - 1) * 90`, `y = player.y + (rand() * 2 - 1) * 90`; 아니면 `x = 40 + rand() * 400`, `y = 120 + rand() * 620`. 마지막에 `x ∈ [40,440]`, `y ∈ [120,740]` 로 clamp.

### I02. HazardLayer 에 지뢰 추가

- Related Files:
  - `app/src/entities/hazards.ts` :: `Mine` 내부 타입, `addMine`, `update` 확장; modify

#### Details
- ```ts
  interface Mine { x: number; y: number; radius: number; explodeAtMs: number }
  interface Flash { x: number; y: number; radius: number; untilMs: number }
  addMine(x: number, y: number, radius: number, explodeAtMs: number): void;
  ```
- `update(nowMs, player, playerRadius, onPlayerHit)` 에 추가(기존 telegraph/beam 처리 뒤):
  1. `nowMs >= explodeAtMs` 인 지뢰마다: `isInsideCircle(player.x, player.y, m.x, m.y, m.radius)` (플레이어 **중심**이 구역 안일 때만 — "그 구역에 있으면")이면 `onPlayerHit()`; `flashes.push({ x, y, radius, untilMs: nowMs + MINE.flashMs })`; 목록에서 제거.
  2. 그리기(경고): 남은 지뢰마다 `fillStyle(0xff1744, blink ? 0.15 : 0.32)` `fillCircle`, `lineStyle(2, 0xff1744, 0.9)` `strokeCircle`, 가운데 `!` 대신 작은 십자선(`lineBetween` 2개) — `blink = floor(nowMs / 100) % 2`. 폭발 직전 남은 시간 비율로 안쪽 채움 원(반지름 `radius * (1 - remain / warnMs)`)을 더 진하게(시간 흐름 시각화).
  3. 폭발 플래시: `untilMs` 전까지 `fillStyle(0xffab40, alpha = (untilMs - now) / flashMs)` `fillCircle`.

### I03. 스폰 연결

- Related Files:
  - `app/src/entities/mines.ts` :: `spawnMines`; new
  - `app/src/scenes/GameScene.ts` :: `spawnByKind`, `IMPLEMENTED_KINDS` 삭제; modify

#### Details
- ```ts
  /** Adds `count` mine zones (default: mineCount(pressure)). Also used by boss B (T08). */
  export function spawnMines(world: World, count?: number): void;
  ```
  - `p = world.difficulty().pressure`; `n = count ?? mineCount(p)`; 각 지뢰 `pos = placeMine(Math.random, world.player, p)`; `world.hazards.addMine(pos.x, pos.y, MINE.radius, world.now() + MINE.warnMs)`.
- GameScene 스폰: `kind === 'mine' ? spawnMines(this.world) : spawnShip(this.world, kind)`. `IMPLEMENTED_KINDS` 상수와 filter 를 **삭제**하고 `unlockedKinds(...)` 결과를 그대로 사용. `SpawnableShip` 대신 `ShipKind`(T04 `enemyStats.ts`)로 `spawnShip` 인자 타입 정리.
- 지뢰는 처치 수·궁극기 게이지와 무관.

### I04. 테스트

- Related Files:
  - `app/test/logic/mines.test.ts` :: new

#### Details
- `mineCount(0)=1, (2)=1, (3.2)=2, (4.4)=3, (10)=3`
- `nearPlayerChance(0)=0, (2)=0.3, (10)=0.7`
- `placeMine`: rand 시퀀스 `[0, 0.5, 0.5]` + p=4(근처 확률 0.6) → 플레이어 위치 그대로(clamp 범위 안일 때); `[0.99, 0, 0]` → (40,120); `[0.99, 1, 1]` 근사 → (440,740); 플레이어가 (10,790) 이고 근처 배치면 clamp 되어 (40,740) 이하.

## Acceptance Criteria
- [ ] 120초 이후 빨간 원 경고가 1초 깜빡이며 채워지다가 폭발, 그때 원 안에 있으면 체력 −1, 밖이면 무사
- [ ] 높은 압박(2주기 등)에서 2~3개 동시 생성, 플레이어 근처에 자주 생김
- [ ] 궁극기를 써도 경고는 남음, 일시정지 중 경고 시간도 멈춤
- [ ] `IMPLEMENTED_KINDS` 가 코드에서 사라지고 5종 모두 스폰
- [ ] 테스트·타입 검사·빌드 통과

## Validation
- `npm --prefix app test` / `npm --prefix app run typecheck` / `npm --prefix app run build`
- `grep -rn IMPLEMENTED_KINDS app/src` — 출력 없음
- 브라우저: `s.run.elapsedMs = 125000` 후 관찰, 경고 원 안에서 대기 → 체력 감소 확인

## Commit Message
```text
feat(enemies): add warning-zone mines and enable all five enemy kinds

Plan: 2026-11-28-difficulty-enemies-boss
Phase: P01-combat-expansion
Task: T06-mines

- add mine zones with a 1s blinking warning and one-shot explosion
- place mines near the player more often as pressure rises, up to 3 at once
- remove the temporary implemented-kind filter
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
