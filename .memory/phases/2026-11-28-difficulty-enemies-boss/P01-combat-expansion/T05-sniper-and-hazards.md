# Task: T05 HazardLayer(조준선·레이저) + 저격형 3모드

## Status: pending

## Goal
조준선(예고선)과 레이저 빔을 그리고 플레이어 판정을 하는 공용 **HazardLayer** 를 만들고, 그 위에 **저격형**을 구현한다. 저격형은 등장마다 가장자리 직선 / 대각선 / 일자 레이저 중 하나를 무작위로 골라, 조준선을 0.5초 보여준 뒤 발사하고, 2초 간격 3회 후 퇴장한다. HazardLayer 는 T06(지뢰)·T08(보스 B 레이저)에서 재사용한다.

## Decision Summary
- D07: 3모드 무작위, 조준선 0.5초 예고, 예고 시작 시점 위치에 고정, 2초 간격 3회 후 퇴장, 처치 가능(처치 수 +1). 레이저는 0.3초 유지·선 전체 즉시 판정.
- 저격형 50초 해금(T01 `UNLOCK_AT_MS.sniper`).

## Implementation

### I01. 기하 유틸(순수)

- Related Files:
  - `app/src/logic/geometry.ts` :: `Segment`, `distancePointToSegment`, `extendRay`, `isInsideCircle`; new

#### Details
- ```ts
  // Pure: must not import phaser.
  export interface Segment { x1: number; y1: number; x2: number; y2: number }
  export const RAY_LENGTH = 1200; // longer than the 480x800 screen diagonal (~933)
  export function distancePointToSegment(px: number, py: number, s: Segment): number;
  export function extendRay(x: number, y: number, angleRad: number, length?: number): Segment;
  export function isInsideCircle(px: number, py: number, cx: number, cy: number, r: number): boolean; // dist <= r
  ```
- `distancePointToSegment`: 길이 0 인 선분이면 점 거리; 아니면 투영 `t = clamp(((p-a)·(b-a)) / |b-a|², 0, 1)` 후 거리.

### I02. 저격형 타임라인(순수)

- Related Files:
  - `app/src/logic/sniper.ts` :: `SniperMode`, `EdgeSide`, `SNIPER`, `SniperPhase`, `sniperTimeline`, `fireAgeMs`, `pickSniperMode`, `pickEdgeSide`; new

#### Details
- ```ts
  export type SniperMode = 'edge' | 'diagonal' | 'laser';
  export type EdgeSide = 'top' | 'left' | 'right';
  export const SNIPER = {
    enterMs: 600, shots: 3, cycleMs: 2000, alignMs: 300, telegraphMs: 500,
    laserMs: 300, laserHalfWidth: 6, bulletSpeed: 900, exitSpeed: 200,
  } as const;
  export type SniperPhase = 'enter' | 'align' | 'telegraph' | 'cooldown' | 'leave';
  export function sniperTimeline(ageMs: number): { phase: SniperPhase; shotIndex: number };
  /** age at which shot `i` fires (end of its telegraph) */
  export function fireAgeMs(shotIndex: number): number;   // 600 + i*2000 + 300 + 500
  export function pickSniperMode(random: number): SniperMode; // [0,1/3) edge, [1/3,2/3) diagonal, else laser
  export function pickEdgeSide(random: number): EdgeSide;     // [0,1/3) top, [1/3,2/3) left, else right
  ```
- `sniperTimeline(age)`: `age < 600` → `{enter, 0}`; `rel = age - 600`, `i = floor(rel / 2000)`; `i >= 3` → `{leave, 3}`; `t = rel - i * 2000`; `t < 300` align, `t < 800` telegraph, 그 외 cooldown; `shotIndex = i`.

### I03. HazardLayer

- Related Files:
  - `app/src/entities/hazards.ts` :: `HazardLayer`; new

#### Details
- ```ts
  import Phaser from 'phaser';
  import { distancePointToSegment, Segment } from '../logic/geometry';

  interface Telegraph { seg: Segment; untilMs: number; color: number; alive?: () => boolean }
  interface Beam { seg: Segment; halfWidth: number; fromMs: number; untilMs: number; color: number; hit: boolean }

  export class HazardLayer {
    constructor(scene: Phaser.Scene);                     // one Graphics, depth 5 (below player 10, HUD 100)
    addTelegraph(seg: Segment, untilMs: number, alive?: () => boolean, color?: number): void; // default 0xff1744
    addBeam(seg: Segment, halfWidth: number, fromMs: number, untilMs: number, color?: number): void; // default 0xff5252
    update(nowMs: number, player: { x: number; y: number }, playerRadius: number, onPlayerHit: () => void): void;
  }
  ```
- `update`:
  1. 목록 정리: telegraph 는 `nowMs < untilMs && (alive?.() ?? true)` 인 것만 남김(**주인 저격형이 죽으면 예고선 즉시 사라짐**); beam 은 `nowMs < untilMs`.
  2. 판정: beam 중 `nowMs >= fromMs && !hit` 이고 `distancePointToSegment(player.x, player.y, seg) <= halfWidth + playerRadius` → `hit = true`, `onPlayerHit()` (빔 1개당 최대 1회; 무적·보호막 처리는 콜백 쪽 `damagePlayer` 가 담당).
  3. 그리기: `g.clear()`; telegraph `lineStyle(2, color, floor(nowMs / 80) % 2 ? 0.35 : 0.8)` + `lineBetween`; beam(`nowMs >= fromMs`) `lineStyle(halfWidth * 2, color, 0.85)` 후 `lineStyle(max(2, halfWidth), 0xffffff, 0.9)` 로 같은 선 한 번 더.
- 시간은 전부 게임 시간(`run.elapsedMs`) — 일시정지 중 멈춤.

### I04. 저격형 엔티티

- Related Files:
  - `app/src/entities/world.ts` :: `World.hazards: HazardLayer`, `EnemyState.spawnId: number`, `EnemyState.sniper: SniperState | null`, `SniperState`; modify
  - `app/src/entities/enemies.ts` :: `SpawnableShip` 에 `'sniper'`, `spawnShip`·`updateEnemy` 분기; modify
  - `app/src/entities/sniper.ts` :: `initSniper`, `updateSniper`; new
  - `app/src/config/keys.ts` :: `TextureKeys.EnemySniper = 'enemy-sniper'`; modify
  - `app/src/scenes/BootScene.ts` :: 텍스처 추가; modify

#### Details
- `SniperState`:
  ```ts
  export interface SniperState {
    mode: SniperMode; side: EdgeSide; spawnedAtMs: number;
    target: { x: number; y: number };   // enter destination
    lastPhase: SniperPhase; firedShots: number; aimAngle: number | null; aimSeg: Segment | null;
  }
  ```
- **함정 — 풀 재사용**: `spawnShip` 은 모든 유형에서 `spawnId = ++spawnCounter`(모듈 변수)와 `sniper: null` 을 반드시 넣는다. 저격형 예고선의 `alive` 는 `() => enemy.active && getEnemyState(enemy).spawnId === id` 로, 같은 스프라이트가 다른 적으로 재사용돼도 옛 예고선이 남지 않게 한다.
- 텍스처 EnemySniper 28×28: `fillStyle(0x26a69a)` `fillCircle(14,14,11)`; `fillStyle(0xffffff)` `fillRect(12,14,4,14)`(아래 방향 총열 — 회전 `aimAngle - π/2` 로 조준 방향을 가리킴).
- `initSniper(world, enemy)`(spawnShip 의 sniper 분기에서 호출):
  - `mode = pickSniperMode(rand)`, `side = mode === 'edge' ? pickEdgeSide(rand) : 'top'`.
  - 시작/목표: edge-top `start (Between(40,440), -20)` → `target (start.x, 50)`; edge-left `(-20, Between(120,520))` → `(30, y)`; edge-right `(GAME_WIDTH+20, y)` → `(GAME_WIDTH-30, y)`; diagonal/laser `(Between(60,420), -20)` → `(x, Between(60,140))`.
  - `enableBody` 를 start 로, `setVelocity((target.x-start.x)/0.6, (target.y-start.y)/0.6)`, `hp = enemyHp('sniper', base)`, `nextFireAtMs = Infinity`.
- `updateSniper(world, enemy)`: `age = now - spawnedAtMs`, `{phase, shotIndex} = sniperTimeline(age)`. **phase 가 바뀌는 순간(edge trigger, `lastPhase` 비교)** 에만 아래 실행:
  - enter→align: `setPosition(target)` `setVelocity(0,0)`; edge 모드면 정렬 이동: top → `setVelocityX((player.x - x) / 0.3)`, left/right → `setVelocityY((player.y - y) / 0.3)`.
  - →telegraph: `setVelocity(0,0)`; 조준 고정 — edge: top `π/2`, left `0`, right `π`; diagonal/laser: `atan2(player - enemy)`. `aimSeg = extendRay(x, y, aimAngle)`; `hazards.addTelegraph(aimSeg, now + SNIPER.telegraphMs, alive)`; `setRotation(aimAngle - π/2)`.
  - 발사: `firedShots <= shotIndex && age >= fireAgeMs(shotIndex)` 이면(phase 와 무관하게 확인) edge/diagonal → `fireEnemyBullet({ x, y, angleRad: aimAngle, speed: SNIPER.bulletSpeed, size: 'small' })`, laser → `hazards.addBeam(aimSeg, SNIPER.laserHalfWidth, now, now + SNIPER.laserMs)`; `firedShots = shotIndex + 1`.
  - →leave: 방향 top/diagonal/laser `(0, -SNIPER.exitSpeed)`, left `(-exitSpeed, 0)`, right `(exitSpeed, 0)` — 화면 밖 회수는 기존 `recycleOffscreen`.
  - align 단계에서 정렬 이동 목표를 넘어가지 않도록 telegraph 진입 시 속도 0 으로 고정(위 규칙).
- `updateEnemy` 의 `sniper` 분기 → `updateSniper`.

### I05. GameScene 연결

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `hazards` 필드·생성·update 호출, `world.hazards`, `IMPLEMENTED_KINDS` 에 `'sniper'`; modify

#### Details
- create: `this.hazards = new HazardLayer(this);` 를 world 생성 전에. world 에 `hazards: this.hazards`.
- update(적 업데이트 이후): `this.hazards.update(now, this.player, PLAYER_HITBOX / 2, () => this.damagePlayer());`
- 궁극기는 예고선·빔을 지우지 않는다(D16 '적 탄 유지'와 동일 취급). 궁극기로 저격형이 죽으면 `alive` 규칙으로 예고선만 사라짐.

### I06. 테스트

- Related Files:
  - `app/test/logic/geometry.test.ts` :: new
  - `app/test/logic/sniper.test.ts` :: new

#### Details
- geometry: 수평 선분 (0,0)-(10,0) 에서 (5,3)→3, (-4,3)→5(끝점), (15,0)→5; 길이 0 선분; `extendRay(0,0,0,100)` → (0,0)-(100,0); `extendRay(10,10,π/2,50)` 끝점 (10,60) `toBeCloseTo`; `isInsideCircle(3,4,0,0,5)` true(경계 포함), `(3,4.01,0,0,5)` false.
- sniper: age 0→enter, 599→enter, 600→align(0), 899→align, 900→telegraph(0), 1399→telegraph, 1400→cooldown(0), 2600→align(1), 6600→leave(3); `fireAgeMs(0)===1400`, `(2)===5400`; `pickSniperMode`·`pickEdgeSide` 경계(0, 0.3333, 0.34, 0.6666, 0.67, 0.999).

## Acceptance Criteria
- [ ] 50초 이후 저격형 등장: 빨간 조준선이 0.5초 깜빡인 뒤 그 선을 따라 빠른 탄 또는 레이저가 나감, 3번 쏘고 퇴장
- [ ] 가장자리 모드는 상단/좌/우에서 플레이어의 열/행으로 이동 후 직선 저격
- [ ] 조준선 도중 저격형을 격추하면 조준선이 즉시 사라지고 발사 없음
- [ ] 레이저에 닿으면 체력 −1(빔당 1회), 무적·보호막 규칙 그대로
- [ ] 테스트·타입 검사·빌드 통과

## Validation
- `npm --prefix app test` / `npm --prefix app run typecheck` / `npm --prefix app run build`
- 브라우저: `s.run.elapsedMs = 60000` 후 관찰; 저격형 수동 스폰은 개발 콘솔에서 `import` 불가하므로 시간 이동으로 확인. 모드별 확인은 여러 번 관찰.

## Commit Message
```text
feat(enemies): add sniper with telegraph lines and laser hazards

Plan: 2026-11-28-difficulty-enemies-boss
Phase: P01-combat-expansion
Task: T05-sniper-and-hazards

- add HazardLayer drawing telegraphs and beams with per-beam player hit
- add sniper with random edge, diagonal and laser modes, 3 shots then exit
- drop a sniper's telegraph immediately when it dies or its sprite is reused
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
