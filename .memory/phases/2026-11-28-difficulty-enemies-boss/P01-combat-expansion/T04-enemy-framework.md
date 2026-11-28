# Task: T04 적 유형 프레임워크 + 일반형·돌진형·방어형

## Status: pending

## Goal
적 행동을 GameScene 밖(`app/src/entities/`)으로 분리하는 구조(World 인터페이스, 유형별 스폰·업데이트)를 만들고, **일반형·돌진형·방어형** 3종을 T01 의 해금·가중치 규칙에 따라 스폰한다. 이후 저격형(T05)·지뢰형(T06)·보스 졸개 소환(T07~T08)은 이 구조에 함수만 추가한다.

## Decision Summary
- D06 일반형(직선 하강 + 플레이어 조준 사격), D08 돌진형(좌·우 상단에서 등장, 약한 유도, 점점 가속, 부딪히면 자폭·처치 수 없음), D09 방어형(느린 이동, 큰 탄 느리게 발사, 방어막 6발+α 동안 피해 50%, 깨지면 125%, 행동 변화 없음).
- D18: 적 탄 풀 300 → 600.
- 수치 규칙은 `app/src/logic/enemyStats.ts`(Phaser 금지), Phaser 를 쓰는 행동은 `app/src/entities/`.

## Implementation

### I01. 유형별 수치·순수 규칙

- Related Files:
  - `app/src/logic/enemyStats.ts` :: `ENEMY_STATS`, `enemyHp`, `CHARGER`, `steerHeading`, `DEFENDER`, `DefenderShield`, `createDefenderShield`, `defenderHit`; new

#### Details
- ```ts
  // Pure rules: must not import phaser.
  import type { EnemyKind } from './difficulty';
  export type ShipKind = Exclude<EnemyKind, 'mine'>;   // kinds that are physics sprites

  export const ENEMY_STATS: Record<ShipKind, { hpMul: number; speedMul: number }> = {
    normal:   { hpMul: 1,   speedMul: 1 },
    charger:  { hpMul: 0.6, speedMul: 1.3 },
    sniper:   { hpMul: 1.5, speedMul: 0 },   // used by T05
    defender: { hpMul: 3,   speedMul: 0.45 },
  };
  export function enemyHp(kind: ShipKind, baseHp: number): number; // max(1, round(baseHp * hpMul))

  export const CHARGER = { turnRadPerSec: 1.2, accel: 120, maxSpeedMul: 2.5, stopSteerAboveMarginPx: 30 } as const;
  /** Turn `heading` toward `target` by at most `maxTurn` radians along the shortest direction. */
  export function steerHeading(heading: number, target: number, maxTurn: number): number;

  export const DEFENDER = {
    baseShieldHits: 6, shieldDamageFactor: 0.5, exposedDamageFactor: 1.25,
    bulletSpeedMul: 0.55, fireIntervalMul: 1.3,
  } as const;
  export interface DefenderShield { up: boolean; hitsLeft: number }
  export function createDefenderShield(pressure: number): DefenderShield; // { up: true, hitsLeft: 6 + floor(max(0, p) / 2) }
  export function defenderHit(shield: DefenderShield, baseDamage?: number): { damage: number; shield: DefenderShield };
  ```
- `steerHeading`: `diff = atan2(sin(target - heading), cos(target - heading))`(−π..π 로 정규화); `|diff| <= maxTurn` → `target` 반환, 아니면 `heading + sign(diff) * maxTurn`.
- `defenderHit(shield, base = 1)`: `shield.up` → `damage = base * 0.5`, `hitsLeft - 1`, 0 이 되면 `up: false`; `!shield.up` → `damage = base * 1.25`, shield 그대로. 새 객체 반환.

### I02. World 인터페이스·적 상태

- Related Files:
  - `app/src/entities/world.ts` :: `Sprite`, `EnemyBulletSpec`, `World`, `EnemyState`, `getEnemyState`; new

#### Details
- ```ts
  import Phaser from 'phaser';
  import type { DifficultyParams } from '../logic/difficulty';
  import type { DefenderShield, ShipKind } from '../logic/enemyStats';

  export type Sprite = Phaser.Physics.Arcade.Sprite;
  export interface EnemyBulletSpec { x: number; y: number; angleRad: number; speed: number; size: 'small' | 'large' }

  /** What entity code may use from GameScene (keeps entities decoupled from the scene class). */
  export interface World {
    readonly scene: Phaser.Scene;
    readonly player: Sprite;
    readonly enemies: Phaser.Physics.Arcade.Group;
    now(): number;                         // run.elapsedMs (game time, stops while paused)
    difficulty(): DifficultyParams;        // current frame's params
    fireEnemyBullet(spec: EnemyBulletSpec): Sprite | null;
  }

  export interface EnemyState {
    kind: ShipKind;
    hp: number;
    nextFireAtMs: number;   // Infinity = never fires
    heading: number;        // radians (charger)
    speed: number;          // px/s (charger current speed)
    shield: DefenderShield | null;
  }
  export function getEnemyState(enemy: Sprite): EnemyState; // enemy.getData('state') as EnemyState
  ```
- GameScene 은 `World` 를 **구현하지 않고**, 객체 리터럴로 만든다(`Phaser.Scene` 에 이미 `scene` 속성(ScenePlugin)이 있어 이름 충돌).

### I03. 텍스처

- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.EnemyCharger='enemy-charger'`, `EnemyDefender='enemy-defender'`, `EnemyDefenderBroken='enemy-defender-broken'`, `EnemyBulletLarge='bullet-enemy-large'`; modify
  - `app/src/config/constants.ts` :: `COLORS.charger=0xffa726`, `COLORS.defender=0xab47bc`; modify
  - `app/src/scenes/BootScene.ts` :: `TEXTURES` 4개 추가; modify

#### Details
- EnemyCharger 24×24 (아래를 향한 화살촉): `fillStyle(COLORS.charger)` `fillTriangle(12,24, 0,0, 24,0)`; `fillStyle(0xffffff)` `fillTriangle(12,16, 8,4, 16,4)`
- EnemyDefender 40×34: 본체 `fillStyle(COLORS.defender)` `fillRect(8,8,24,18)`; 방어막 `lineStyle(3, COLORS.shield, 0.9)` `strokeEllipse(20,17,38,32)`
- EnemyDefenderBroken 40×34: 본체만(같은 크기 → 텍스처 교체 시 몸체 크기 유지)
- EnemyBulletLarge 20×20: `fillStyle(0xce93d8)` `fillCircle(10,10,9)`; `fillStyle(0xffffff, 0.7)` `fillCircle(10,10,4)`

### I04. 스폰·업데이트

- Related Files:
  - `app/src/entities/enemies.ts` :: `spawnShip`, `updateEnemy`, `onEnemyBulletHit`; new

#### Details
- ```ts
  import type { DifficultyParams } from '../logic/difficulty';
  export type SpawnableShip = 'normal' | 'charger' | 'defender';   // sniper added in T05
  export function spawnShip(world: World, kind: SpawnableShip, at?: { x: number; y: number }): Sprite | null;
  export function updateEnemy(world: World, enemy: Sprite, dtMs: number): void;
  /** Returns true when the enemy died. Applies defender shield rules and texture swap. */
  export function onEnemyBulletHit(world: World, enemy: Sprite, baseDamage?: number): boolean;
  ```
- `spawnShip` 공통(풀 재사용 함정 대비 **매번 전부 재설정**):
  1. `enemy = world.enemies.get()`; null 이면 null.
  2. `texture` = normal `TextureKeys.Enemy` / charger `EnemyCharger` / defender `EnemyDefender`.
  3. `pos = at ?? 유형별 기본 위치`; `enemy.enableBody(true, pos.x, pos.y, true, true); enemy.setTexture(texture); enemy.setBodySize(enemy.width, enemy.height, true); enemy.setRotation(0).setAngularVelocity(0).clearTint().setAlpha(1);`
  4. `d = world.difficulty()`, `hp = enemyHp(kind, d.baseEnemyHp)`, state 를 새 객체로 `enemy.setData('state', state)`.
  - normal: 기본 위치 `(Between(30, 450), -30)`; `setVelocity(0, d.enemySpeed)`; `nextFireAtMs = now + Between(400, d.enemyFireIntervalMs)`; heading 0, speed 0, shield null.
  - charger: `left = Math.random() < 0.5`; 기본 위치 `(left ? 20 : GAME_WIDTH - 20, -20)`; `heading = atan2(player.y - y, player.x - x)`; `speed = d.enemySpeed * 1.3`; `nextFireAtMs = Infinity`; 속도는 update 에서 설정.
  - defender: 기본 위치 `(Between(50, 430), -40)`; `setVelocity(0, d.enemySpeed * 0.45)`; `shield = createDefenderShield(d.pressure)`; `nextFireAtMs = now + Between(600, round(d.enemyFireIntervalMs * 1.3))`.
- `updateEnemy(world, enemy, dtMs)`: `st = getEnemyState(enemy)`, `now`, `d`.
  - normal: `enemy.y >= 0 && now >= st.nextFireAtMs` → `fireEnemyBullet({ x, y: y + 14, angleRad: angleTo(player), speed: d.enemyBulletSpeed, size: 'small' })`, `nextFireAtMs = now + d.enemyFireIntervalMs`.
  - charger: `enemy.y < player.y - CHARGER.stopSteerAboveMarginPx` 일 때만 `st.heading = steerHeading(st.heading, angleTo(player), CHARGER.turnRadPerSec * dtMs / 1000)`(지나친 뒤에는 직진 → '크게 피하면 스쳐 지나감'); `st.speed = min(d.enemySpeed * 1.3 * CHARGER.maxSpeedMul, st.speed + CHARGER.accel * dtMs / 1000)`; `enemy.setVelocity(cos(heading) * speed, sin(heading) * speed)`; `enemy.setRotation(st.heading - Math.PI / 2)`(텍스처가 아래 방향이므로).
  - defender: normal 과 같되 `speed = d.enemyBulletSpeed * 0.55`, `size: 'large'`, 간격 `round(d.enemyFireIntervalMs * 1.3)`.
- `onEnemyBulletHit(world, enemy, base = 1)`:
  1. `st.shield` 이 있으면 `wasUp = st.shield.up`; `r = defenderHit(st.shield, base)`; `st.shield = r.shield`; `damage = r.damage`; `wasUp && !r.shield.up` 이면 `enemy.setTexture(TextureKeys.EnemyDefenderBroken)`(크기 동일 → 몸체 재설정 불필요). 없으면 `damage = base`.
  2. `st.hp -= damage`; `st.hp <= 1e-6` 이면 `true` 반환(죽음 처리는 GameScene `killEnemy`).
  3. 아니면 기존 흰색 깜빡임(`setTintFill(0xffffff)` 50ms 후 `clearTint`) 후 `false`.

### I05. GameScene 연결

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `world` 필드, `create`, `update`, `spawnEnemy` 삭제 → `spawnByKind`, `fireEnemyBullet` 시그니처 변경, `onBulletHitEnemy`; modify

#### Details
- `ENEMY_BULLET_POOL = 600`(그룹 maxSize).
- `private world!: World;` — create 에서 player/그룹 생성 **이후**:
  ```ts
  this.world = {
    scene: this,
    player: this.player,
    enemies: this.enemies,
    now: () => this.run.elapsedMs,
    difficulty: () => this.diff,
    fireEnemyBullet: (spec) => this.fireEnemyBullet(spec),
  };
  ```
  `private diff!: DifficultyParams;` 을 매 프레임 `update` 초반에 `this.diff = getDifficulty(now, { bossAlive: false })` 로 갱신(create 에서도 `getDifficulty(0, …)` 로 초기화).
- `IMPLEMENTED_KINDS: ReadonlySet<EnemyKind> = new Set(['normal', 'charger', 'defender'])` (T05 sniper, T06 mine 추가 후 T06 에서 이 필터 삭제).
- 스폰: `available = unlockedKinds(now, ctx).filter(k => IMPLEMENTED_KINDS.has(k))`; `kind = available.length ? pickKind(kindWeights(diff.pressure, available), Math.random()) : 'normal'`; `spawnShip(this.world, kind as SpawnableShip)`.
- 적 루프: 기존 사격 루프를 `for (const e of this.enemies.getChildren() as Sprite[]) if (e.active) updateEnemy(this.world, e, dt);` 로 교체.
- `fireEnemyBullet(spec: EnemyBulletSpec): Sprite | null`: `get()` → `enableBody(true, spec.x, spec.y, true, true)`; `setTexture(spec.size === 'large' ? TextureKeys.EnemyBulletLarge : TextureKeys.EnemyBullet)`; 몸체 `small → setCircle(4, 1, 1)`, `large → setCircle(8, 2, 2)`; `v = this.physics.velocityFromRotation(spec.angleRad, spec.speed)`; `setVelocity(v.x, v.y)`; 반환.
- `onBulletHitEnemy`: 기존 active 가드·탄 비활성화 후 `if (onEnemyBulletHit(this.world, enemy)) this.killEnemy(enemy);` — 기존 `getData('hp')` 사용 코드 삭제.
- 화면 밖 회수(`recycleOffscreen`)는 그대로 — 돌진형이 옆으로 빠져나가도 회수됨.

### I06. 테스트

- Related Files:
  - `app/test/logic/enemyStats.test.ts` :: new

#### Details
- `enemyHp('normal', 3)===3`, `('charger', 1)===1`(최소 1), `('charger', 5)===3`, `('defender', 2)===6`
- `steerHeading(0, 1, 0.2)===0.2`, `(0, 0.1, 0.2)===0.1`, `(3.0, -3.0, 0.1)` → 3.1(최단 방향은 +, π 경계 넘어감), `(0, -1, 0.2)===-0.2`
- `createDefenderShield(0).hitsLeft===6`, `(4).hitsLeft===8`
- 6번 `defenderHit` → 각 damage 0.5, 6번째 후 `up:false`; 7번째 damage 1.25

## Acceptance Criteria
- [ ] 0~30초 일반형만, 30초부터 돌진형(좌·우 상단에서 대각선, 약하게 따라오다 지나치면 직진), 90초 이후 방어형(느림, 큰 보라 탄, 방어막 깨지면 링 사라짐)
- [ ] 돌진형과 부딪히면 체력 −1 이고 처치 수 변화 없음, 총으로 격추하면 처치 수 +1
- [ ] 방어형은 방어막 동안 오래 버티고 깨진 뒤 빨리 죽음
- [ ] 테스트·타입 검사·빌드 통과, 일반 플레이 60 FPS

## Validation
- `npm --prefix app test` / `npm --prefix app run typecheck` / `npm --prefix app run build`
- 브라우저: 콘솔 `s.run.elapsedMs = 95000` 후 수 초 관찰 → `s.enemies.getChildren().filter(e=>e.active).map(e=>e.getData('state').kind)` 에 charger·defender 포함

## Commit Message
```text
feat(enemies): add enemy framework with normal, charger and defender

Plan: 2026-11-28-difficulty-enemies-boss
Phase: P01-combat-expansion
Task: T04-enemy-framework

- move enemy behavior to entities with a World interface and typed state
- spawn by unlock schedule and weights; add homing charger and shielded defender
- raise the enemy bullet pool to 600 and support large bullets
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
