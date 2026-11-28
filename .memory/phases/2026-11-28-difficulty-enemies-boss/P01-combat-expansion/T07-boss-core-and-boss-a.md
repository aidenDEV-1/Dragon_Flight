# Task: T07 보스 공통 + 보스 A「포격함」

## Status: done

## Goal
매 주기 75초 지점(75, 255, 435초…)에 보스가 위에서 내려와 등장하고, 화면 **최상단 체력 바**(페이즈 구분선 60%/25%, 데미지 잔상)로 체력이 줄어드는 게 보이며, 체력 비율에 따라 Phase 1 → 2 → Final 로 스킬이 강해지게 한다. 보스가 살아 있는 동안 난이도는 T01 의 보스 유예 규칙을 따르고, 처치하면 **처치 수 +5000**. 궁극기는 보스에게 최대 체력 10% 피해, 보스 명중은 궁극기 게이지 +0.1%. 이 Task 는 보스 A「포격함」(탄막형) 패턴까지 구현한다(보스 B 는 T08).

## Decision Summary
- D11(75초 등장, 2종 교대, 페이즈 100~60/60~25/25~0, 전환 시 1초 무적, 최상단 체력 바), D12 보스 A 패턴, D13(처치 수 5000), D16(궁극기 10%, 명중 충전 +0.1%), D17(보스 중 HUD 아래로).
- 보스 체력: 1주기 350, 주기마다 ×(1 + 0.5·cycle) — 보통 Lv4 무기(초당 ~17발, 명중 ~60%)로 약 35초.
- 이전 보스가 아직 살아 있으면 그 주기의 보스는 **건너뜀**(동시에 두 보스 없음).

## Implementation

### I01. 보스 규칙(순수)

- Related Files:
  - `app/src/logic/boss.ts` :: 아래 전부; new

#### Details
- ```ts
  // Pure: must not import phaser.
  export type BossKind = 'A' | 'B';
  export type BossPhase = 'P1' | 'P2' | 'FINAL';
  export const BOSS = {
    baseHp: 350, hpPerCycle: 0.5, killCredit: 5000,
    phase2At: 0.6, finalAt: 0.25, phaseInvulnMs: 1000,
    enterMs: 2000, startY: -80, fightY: 120,
  } as const;
  export const BOSS_NAMES: Record<BossKind, string> = { A: '포격함', B: '요새' };

  export function bossKindForCycle(cycle: number): BossKind;       // cycle % 2 === 0 ? 'A' : 'B'
  export function bossMaxHp(cycle: number): number;                // round(350 * (1 + 0.5 * cycle))
  export function bossPhaseFor(hp: number, maxHp: number): BossPhase; // ratio > 0.6 P1, > 0.25 P2, else FINAL
  /** true when game time crosses the in-cycle 75s mark this frame and no boss is alive */
  export function shouldSpawnBoss(prevElapsedMs: number, elapsedMs: number, bossAlive: boolean): boolean;

  export interface BossHealth { hp: number; maxHp: number; phase: BossPhase; invulnUntilMs: number }
  export interface BossDamageResult { health: BossHealth; phaseChanged: boolean; dead: boolean }
  export function applyBossDamage(h: BossHealth, damage: number, nowMs: number, ignoreInvuln?: boolean): BossDamageResult;
  ```
- `shouldSpawnBoss`: `bossAlive` → false. `a = toCycleTime(prev)`, `b = toCycleTime(now)`(T01 `difficulty.ts`). 같은 cycle 이면 `a.inCycleMs < 75_000 && b.inCycleMs >= 75_000`; cycle 이 달라졌으면 `b.inCycleMs >= 75_000`.
- `applyBossDamage`: `!ignoreInvuln && nowMs < invulnUntilMs` → 변화 없음(phaseChanged/dead false). 아니면 `hp' = max(0, hp - damage)`, `phase' = bossPhaseFor(hp', maxHp)`, `phaseChanged = phase' !== phase`, `dead = hp' <= 0`; `phaseChanged && !dead` 면 `invulnUntilMs = nowMs + 1000`. 새 객체 반환.

### I02. 보스 엔티티 + 보스 A 패턴

- Related Files:
  - `app/src/entities/boss.ts` :: `Boss`; new
  - `app/src/entities/bossA.ts` :: `updateBossA`; new
  - `app/src/config/keys.ts` :: `TextureKeys.BossA = 'boss-a'`, `BossB = 'boss-b'`; modify
  - `app/src/scenes/BootScene.ts` :: 보스 텍스처 2개; modify

#### Details
- 텍스처: BossA 120×64 — `fillStyle(0x8d6e63)` `fillTriangle(0,10, 120,10, 60,64)`; `fillStyle(0xef5350)` `fillRect(30,0,60,22)`; `fillStyle(0xffeb3b)` `fillCircle(60,30,8)`. BossB 140×80 — `fillStyle(0x455a64)` `fillRect(0,10,140,56)`; `fillStyle(0x26a69a)` `fillRect(10,0,30,80)` + `fillRect(100,0,30,80)`; `fillStyle(0xff1744)` `fillCircle(70,38,10)`. (B 는 T08 에서 사용, 텍스처는 여기서 미리 생성)
- ```ts
  export interface BossTimers { [key: string]: number }   // next-fire times (game ms)
  export class Boss {
    readonly sprite: Sprite;
    readonly kind: BossKind;
    readonly cycle: number;
    health: BossHealth;
    readonly spawnedAtMs: number;
    phaseStartedAtMs: number;
    timers: BossTimers;
    spiralAngle: number;      // radians (A final)
    burstLeft: number;        // remaining aimed shots in a burst (A final)
    patrolDir: 1 | -1;
    constructor(world: World, kind: BossKind, cycle: number);
    isEntering(nowMs: number): boolean;      // nowMs - spawnedAtMs < BOSS.enterMs
    update(world: World, dtMs: number): void;
    /** returns the damage result; caller handles rewards/UI */
    hit(damage: number, nowMs: number, ignoreInvuln?: boolean): BossDamageResult;
    destroy(): void;
  }
  ```
  - 생성: `sprite = world.scene.physics.add.sprite(GAME_WIDTH / 2, BOSS.startY, kind === 'A' ? TextureKeys.BossA : TextureKeys.BossB)`; `setDepth(9)`; `(body as Arcade.Body).setImmovable(true)`; 몸체 `setBodySize(width * 0.8, height * 0.7, true)`; `setVelocity(0, (BOSS.fightY - BOSS.startY) / (BOSS.enterMs / 1000))`. `health = { hp: max, maxHp: bossMaxHp(cycle), phase: 'P1', invulnUntilMs: 0 }`. timers `{}`, spiralAngle 0, burstLeft 0, patrolDir 1.
  - `update`: 등장 중이면 `y >= BOSS.fightY` 일 때 `setVelocity(0,0)`, `y = fightY` 고정 후 return. 등장 끝나면 `switch (kind)`: `'A'` 와 **default**(T08 전까지 B 도 A 패턴 사용) → `updateBossA(world, this, dtMs)`. 페이즈 무적 중에는 `sprite.setAlpha(floor(now/80)%2 ? 0.5 : 1)` 아니면 1.
  - `hit`: `health = applyBossDamage(...)` 결과 반영; `phaseChanged` 면 `timers = {}`, `phaseStartedAtMs = now`; 반환.
- `updateBossA(world, boss, dtMs)` — 수치 상수 `BOSS_A` 를 파일 상단에 정의:
  ```ts
  const BOSS_A = {
    patrolMinX: 80, patrolMaxX: 400, patrolSpeed: 80, finalPatrolSpeed: 140,
    fanMs: { P1: 1400, P2: 1200 }, fanCount: 5, fanStepDeg: 15,
    ringMs: 2500, ringCount: 16, ringSpeedMul: 0.8,
    spiralMs: 120, spiralStepDeg: 17, spiralSpeedMul: 0.9,
    burstMs: 2000, burstShots: 3, burstGapMs: 120, burstSpeedMul: 1.3,
    summonMs: { P2: 6000, FINAL: 5000 }, summonOffsetX: 50, firstShotDelayMs: 600,
  } as const;
  ```
  - 타이머 헬퍼: `due(key, intervalMs)` — `timers[key] ??= now + firstShotDelayMs`; `now >= timers[key]` 이면 `timers[key] = now + intervalMs` 하고 true.
  - 이동: x 를 `patrolSpeed`(FINAL 은 `finalPatrolSpeed`)로 좌우 왕복(`patrolMin/MaxX` 에서 방향 반전), `setVelocity(dir * speed, 0)`.
  - 공통: `base = angleTo(player)`, `spd = world.difficulty().enemyBulletSpeed`.
  - P1: `due('fan', 1400)` → 5발, 각도 `base + (i - 2) * 15°`, small.
  - P2: `due('fan', 1200)` 부채꼴 + `due('ring', 2500)` 16발 `i * 22.5° + rand*22.5°`, 속도 `spd*0.8` + `due('summon', 6000)` → `spawnShip(world, 'normal', { x: x ± 50, y: y + 30 })` 2기.
  - FINAL: `due('spiral', 120)` → 각도 `spiralAngle` 과 `spiralAngle + π` 2발(`spd*0.9`), `spiralAngle += 17°` / `due('burst', 2000)` → `burstLeft = 3` 후 `due('burstShot', 120)` 마다 `burstLeft > 0` 이면 조준 1발(`spd*1.3`), `burstLeft--` / `due('summon', 5000)` → `spawnShip(world, 'charger', { x: x ± 50, y: y + 30 })` 2기.
  - 모든 탄은 `world.fireEnemyBullet({ x: boss.x, y: boss.y + 24, angleRad, speed, size: 'small' })`.

### I03. 보스 체력 바

- Related Files:
  - `app/src/ui/BossBar.ts` :: `BossBar`; new
  - `app/src/ui/Hud.ts` :: `setTopOffset(offsetPx)`; modify

#### Details
- ```ts
  export const BOSS_BAR = { x: 8, y: 6, w: 464, h: 14, hudOffset: 40, trailDropPerSec: 0.5 } as const;
  export class BossBar {
    constructor(scene: Phaser.Scene);   // Graphics + name Text, depth 100, hidden
    show(name: string): void;           // visible, trail = 1
    hide(): void;
    update(health: BossHealth, dtMs: number): void;
  }
  ```
  - `update`: `ratio = hp / maxHp`; 잔상 `trail = max(ratio, trail - 0.5 * dtMs / 1000)`; 다시 그림: 배경 `0x263238`(alpha 0.9) 전체 → 잔상 `0xffffff`(alpha 0.6) 너비 `w * trail` → 체력 색(P1 `0xffa726`, P2 `0xff7043`, FINAL `0xff1744`) 너비 `w * ratio` → 구분선 흰 2px at `x + w * 0.6`, `x + w * 0.25` → 테두리. 이름 텍스트 (12, 22) 13px: `` `${name}  ${phase === 'FINAL' ? 'FINAL' : phase === 'P2' ? 'PHASE 2' : 'PHASE 1'}` `` (바뀔 때만 setText).
- `Hud.setTopOffset(px)`: hp/time/kills/power 텍스트의 y 를 원래 값 + px 로(원래 y 를 생성 시 저장).

### I04. GameScene 연결

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `boss`, `bossBar`, `bossColliders`, `prevElapsedMs`, `update`, `useUltimate`, `onBulletHitBoss`, `onBossDefeated`; modify

#### Details
- 필드: `private boss!: Boss | null; private bossBar!: BossBar; private bossColliders!: Phaser.Physics.Arcade.Collider[];` — **create 에서 `this.boss = null; this.bossColliders = []`** (씬 인스턴스 재사용 함정: 이전 판 보스 참조가 남으면 새 판에서 보스가 "살아있는" 것으로 취급됨).
- 난이도: `this.diff = getDifficulty(now, { bossAlive: this.boss !== null })`; 스폰의 `unlockedKinds(now, { bossAlive: … })` 도 동일.
- 보스 생성(update 초반, elapsed 갱신 직후): `if (shouldSpawnBoss(prev, now, this.boss !== null)) this.spawnBoss(toCycleTime(now).cycle)`; 프레임 끝에 `prev = now` 저장(create 에서 `prevElapsedMs = 0`).
- `spawnBoss(cycle)`: `kind = bossKindForCycle(cycle)`; `this.boss = new Boss(this.world, kind, cycle)`; 충돌은 **스프라이트를 첫 인자로** 등록(그룹을 먼저 두면 콜백 인자 순서가 바뀌는 Phaser 동작 회피, 기존 `overlap(player, enemies)` 와 같은 방향):
  ```ts
  this.bossColliders = [
    this.physics.add.overlap(this.boss.sprite, this.playerBullets, (_b, bullet) => this.onBulletHitBoss(bullet as Sprite)),
    this.physics.add.overlap(this.player, this.boss.sprite, () => this.damagePlayer()),
  ];
  this.bossBar.show(BOSS_NAMES[kind]); this.hud.setTopOffset(BOSS_BAR.hudOffset); this.hud.flash('WARNING! BOSS');
  ```
- `onBulletHitBoss(bullet)`: `if (!bullet.active || !this.boss) return; bullet.disableBody(true, true); if (this.boss.isEntering(now)) return;` → `this.run.ultGauge = chargeUlt(g, ULT_PER_BOSS_HIT)`; `r = this.boss.hit(1, now)`; `r.phaseChanged` → `hud.flash(r.health.phase === 'FINAL' ? 'FINAL PHASE' : 'PHASE 2')` + `cameras.main.shake(200, 0.006)`; `r.dead` → `onBossDefeated()`.
- `onBossDefeated()`: `run.kills += BOSS.killCredit`; `cameras.main.flash(400, 255, 200, 120)` + `shake(400, 0.01)`; colliders `destroy()`; `boss.destroy()`; `this.boss = null`; `bossBar.hide()`; `hud.setTopOffset(0)`; `hud.flash('BOSS DEFEATED +5000')`.
- update: `if (this.boss) { this.boss.update(this.world, dt); this.bossBar.update(this.boss.health, dt); }`
- `useUltimate`: T03 의 `// T07` 자리에 `if (this.boss && !this.boss.isEntering(now)) { const r = this.boss.hit(this.boss.health.maxHp * ULT_BOSS_DAMAGE_RATIO, now, true); if (r.dead) this.onBossDefeated(); else if (r.phaseChanged) … 같은 연출 }`.
- `endRun` 시 보스는 physics.pause 로 함께 멈춤(추가 처리 불필요). 씬 종료 시 스프라이트는 자동 파괴.

### I05. 테스트

- Related Files:
  - `app/test/logic/boss.test.ts` :: new

#### Details
- `bossKindForCycle(0..3)` = A,B,A,B; `bossMaxHp(0)=350, (1)=525, (2)=700`
- `bossPhaseFor(350,350)=P1`, `(211,350)=P1`(0.6029), `(210,350)=P2`(=0.6), `(88,350)=P2`, `(87.5,350)=FINAL`(=0.25), `(0,350)=FINAL`
- `shouldSpawnBoss(74_990, 75_005, false)=true`, `(75_005, 75_020, false)=false`, `(74_990, 75_005, true)=false`, `(254_990, 255_010, false)=true`, `(10_000, 76_000, false)=true`(시간 점프)
- `applyBossDamage`: P1→P2 경계 넘으면 phaseChanged, invuln now+1000; 무적 중 피해 무시; `ignoreInvuln` 이면 무적 중에도 적용; hp 음수 안 됨, dead true.

## Execution Notes (2026-11-28)
- 패턴 타이머 `due(key, intervalMs, nowMs)` 를 T08 계획보다 앞당겨 `Boss` 메서드로 구현(bossA 가 사용). T08 은 여기에 주기 계수만 추가하면 됨.
- 브라우저 검증: 75초 등장·바·HUD 오프셋, 유예 압박 1.0(잡몹 normal/charger만), 110초 이후 곡선값, 명중 피해·게이지 충전, P2/FINAL 전환·라벨, FINAL 탄막 60 FPS, 궁극기 10%, 처치 +5000·바 숨김·HUD 복귀, 재시작 시 보스 없음.

## Acceptance Criteria
- [ ] 75초에 'WARNING! BOSS' 와 함께 포격함이 내려오고 최상단 체력 바·이름·PHASE 표시, 기존 HUD 가 바 아래로 내려감
- [ ] 맞힐수록 바가 줄고 흰 잔상이 뒤따라 줄어듦, 60%·25% 에서 PHASE 2 / FINAL 전환(1초 무적 깜빡임), 패턴이 표대로 강해짐(부채꼴 → +원형·일반형 소환 → 나선·3연발·돌진형 소환)
- [ ] 보스 생존 중 75~110초 잡몹 압박 1.0 유지, 처치 시 처치 수 +5000·바 사라짐·HUD 원위치
- [ ] 궁극기로 보스 체력 10% 감소, 보스 명중 시 게이지 소량 증가
- [ ] 재시작(Enter) 시 보스 없음
- [ ] 테스트·타입 검사·빌드 통과, 보스 Final 탄막 중 60 FPS

## Validation
- `npm --prefix app test` / `npm --prefix app run typecheck` / `npm --prefix app run build`
- 브라우저: `s.run.elapsedMs = 74000` → 1초 후 `s.boss` 존재, `s.boss.health` 확인; `s.boss.health = {...s.boss.health, hp: 200}` 로 페이즈 전환 관찰; `s.boss.hit(9999, s.run.elapsedMs, true)` 후 `onBossDefeated` 경로는 실제 탄 명중으로 확인(또는 hp 1 로 설정 후 사격)

## Commit Message
```text
feat(boss): add boss core with phases, top HP bar and the gunship boss

Plan: 2026-11-28-difficulty-enemies-boss
Phase: P01-combat-expansion
Task: T07-boss-core-and-boss-a

- spawn a boss at 75s of each cycle with phase thresholds and 1s phase invulnerability
- draw a full-width HP bar with phase ticks and a damage trail; shift the HUD below it
- add gunship patterns (fan, ring, spiral, aimed bursts, minion summons)
- grant 5000 kills on defeat and connect ultimate damage and gauge charge
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 6b9ae3a
