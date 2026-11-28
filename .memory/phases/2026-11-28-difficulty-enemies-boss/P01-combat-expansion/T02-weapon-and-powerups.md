# Task: T02 무기 20단계 + 파워업 3종(P·S·H) + 보호막·연사 가속

## Status: pending

## Goal
무기를 5단계에서 **20단계**(1줄 → 2줄 → 부채꼴 → 부채꼴 2줄)로 확장하고, 파워업을 **P 공격 / S 보호막 / H 회복** 3종으로 늘린다. 20단계에서 P 를 먹으면 5초간 연사 가속, S 는 피격 1회 무효, H 는 체력 +1(최대 3). 화면에서 각 파워업이 색으로 구분되고, 보호막은 플레이어 주위 파란 원으로 보인다.

## Decision Summary
- D14(드롭 12%, 가중치 P60/S25/H15, 회복 최대 3, 보호막 중첩 없음), D15(20단계 표, 발사 간격 250→140ms), D18(플레이어 탄 풀 200→600).
- 규칙은 `app/src/logic/` 순수 함수(Phaser import 금지).

## Implementation

### I01. 무기 20단계

- Related Files:
  - `app/src/logic/weapon.ts` :: `WEAPON_TABLE` 삭제, `MAX_POWER_LEVEL=20`, `getWeaponSpec`, `nextPowerLevel`, `fireIntervalMs`; `POWERUP_DROP_CHANCE`·`shouldDropPowerup` 는 `powerups.ts` 로 **이동**(여기서 삭제); modify

#### Details
- ```ts
  export interface ShotSpec { offsetX: number; angleDeg: number } // 0 = straight up, negative = left
  export interface WeaponSpec { intervalMs: number; shots: readonly ShotSpec[] }
  export const MIN_POWER_LEVEL = 1;
  export const MAX_POWER_LEVEL = 20;
  export const PLAYER_BULLET_SPEED = 600;
  export const NARROW_STEP_DEG = 6;
  export const FAN_TOTAL_DEG = 60;
  export const DOUBLE_ROW_OFFSET_X = 10;
  export const RAPID_FIRE_INTERVAL_FACTOR = 0.6;

  export function getWeaponSpec(level: number): WeaponSpec;   // memoized per level (return the same object)
  export function nextPowerLevel(level: number): number;      // min(20, clamp(level)+1)
  export function fireIntervalMs(level: number, rapid: boolean): number;
  ```
- **패턴 생성**(`lv = clamp(trunc(level), 1, 20)`, NaN→1):
  - `tier = ceil(lv / 5)` (1..4), `k = lv - (tier - 1) * 5` (1..5)
  - narrow(n): `n` 발, 각도 `(i - (n - 1) / 2) * NARROW_STEP_DEG` (i=0..n-1), offsetX 0
  - fan(n): `n` 발, 각도 `-30 + i * (60 / (n - 1))`, offsetX 0
  - tier1 = narrow(k) / tier2 = narrow(k) 를 offsetX `-10` 과 `+10` 두 줄로(총 2k발) / tier3 = fan(k + 4) / tier4 = fan(k + 4) 두 줄(총 2(k+4)발)
  - `intervalMs = round(250 - (lv - 1) * 110 / 19)` (Lv1 250, Lv10 198, Lv20 140)
- `fireIntervalMs(level, rapid) = rapid ? round(getWeaponSpec(level).intervalMs * 0.6) : getWeaponSpec(level).intervalMs`
- 레벨별 결과 객체를 `Map<number, WeaponSpec>` 에 캐시(매 발사마다 배열 생성 방지).

### I02. 파워업 규칙

- Related Files:
  - `app/src/logic/powerups.ts` :: `PowerupKind`, `POWERUP_DROP_CHANCE`, `POWERUP_WEIGHTS`, `RAPID_FIRE_MS`, `shouldDropPowerup`, `pickPowerupKind`, `applyPowerup`; new
  - `app/src/logic/playerHealth.ts` :: `HealthState.shield`, `HitResult.shieldBroken`, `SHIELD_BREAK_INVINCIBLE_MS`, `applyHit`, `healOne`; modify
  - `app/src/logic/runState.ts` :: `RunState.rapidFireUntilMs`; modify

#### Details
- `playerHealth.ts`:
  ```ts
  export const SHIELD_BREAK_INVINCIBLE_MS = 1000;
  export interface HealthState { hp: number; invincibleUntilMs: number; shield: boolean }
  export interface HitResult { state: HealthState; damaged: boolean; dead: boolean; shieldBroken: boolean }
  export function createHealth(): HealthState; // { hp: 3, invincibleUntilMs: 0, shield: false }
  export function applyHit(state: HealthState, nowMs: number): HitResult;
  export function healOne(state: HealthState): { state: HealthState; healed: boolean };
  ```
  - `applyHit` 순서: ① `hp <= 0` → dead, 변화 없음 ② 무적 중 → 변화 없음 ③ **`shield` 이면** `{ ...state, shield: false, invincibleUntilMs: now + 1000 }`, `damaged:false, shieldBroken:true` ④ 그 외 기존대로 hp-1 + 1500ms 무적. 모든 결과에 `shieldBroken` 필드 포함(기본 false). 입력 불변.
  - `healOne`: `hp < PLAYER_MAX_HP` 면 hp+1, healed true; 아니면 그대로, healed false.
- `runState.ts`: `rapidFireUntilMs: number` 추가, `createRunState` 에서 0.
- `powerups.ts`:
  ```ts
  export type PowerupKind = 'power' | 'shield' | 'heal';
  export const POWERUP_DROP_CHANCE = 0.12;
  export const POWERUP_WEIGHTS = { power: 60, shield: 25, heal: 15 } as const;
  export const RAPID_FIRE_MS = 5000;
  export function shouldDropPowerup(random: number): boolean;     // random < 0.12
  export function pickPowerupKind(random: number): PowerupKind;   // [0,0.6) power, [0.6,0.85) shield, [0.85,1) heal
  export interface PowerupTarget { powerLevel: number; rapidFireUntilMs: number; health: HealthState }
  export interface PowerupResult extends PowerupTarget { message: string }
  export function applyPowerup(target: PowerupTarget, kind: PowerupKind, nowMs: number): PowerupResult;
  ```
  - power: `powerLevel < 20` → `nextPowerLevel`, message `'POWER UP!'`; 20 이면 `rapidFireUntilMs = nowMs + RAPID_FIRE_MS`(남은 시간에 더하지 않고 **덮어씀**), message `'RAPID FIRE!'`
  - shield: `health.shield = true`(이미 true 여도 true), message `'SHIELD!'`
  - heal: `healOne` → healed 면 `'HP +1'`, 아니면 `'HP FULL'`
  - 입력 객체 불변, 새 객체 반환.

### I03. 텍스처·색상

- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.PowerupShield = 'powerup-shield'`, `TextureKeys.PowerupHeal = 'powerup-heal'` 추가(기존 `Powerup` 은 P 공격용으로 유지); modify
  - `app/src/config/constants.ts` :: `COLORS.shield = 0x4fc3f7`, `COLORS.heal = 0xf06292` 추가; modify
  - `app/src/scenes/BootScene.ts` :: `TEXTURES` 배열에 2개 추가; modify

#### Details
- PowerupShield 20×20: `fillStyle(COLORS.shield)` `fillCircle(10,10,10)`; `lineStyle(2, 0xffffff)` `strokeCircle(10,10,6)`
- PowerupHeal 20×20: `fillStyle(COLORS.heal)` `fillCircle(10,10,10)`; `fillStyle(0xffffff)` `fillRect(8,4,4,12)` + `fillRect(4,8,12,4)`(흰 십자)

### I04. GameScene·HUD 연결

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `create`(풀 600, 보호막 원), `update`(발사 간격·보호막 원 위치), `killEnemy`, `dropPowerup`, `onPlayerGetPowerup`, `damagePlayer`; modify
  - `app/src/ui/Hud.ts` :: `update` — 무기 단계 표시; modify

#### Details
- 상수: `PLAYER_BULLET_POOL = 600`. `this.playerBullets = this.physics.add.group({ defaultKey: TextureKeys.PlayerBullet, maxSize: PLAYER_BULLET_POOL })`.
- 발사: `this.run.nextFireAtMs = now + fireIntervalMs(this.run.powerLevel, now < this.run.rapidFireUntilMs)`.
- `fireWeapon` 은 기존 루프 그대로(`getWeaponSpec` 이 최대 18발 반환). 풀이 비면 `return`(남은 탄 생략) 유지.
- 드롭: `import { applyPowerup, pickPowerupKind, PowerupKind, shouldDropPowerup } from '../logic/powerups'`.
  - `dropPowerup(x, y)`: kind = `pickPowerupKind(Math.random())`; `texture = { power: TextureKeys.Powerup, shield: TextureKeys.PowerupShield, heal: TextureKeys.PowerupHeal }[kind]`; `powerup.enableBody(true, x, y, true, true); powerup.setTexture(texture); powerup.setData('kind', kind); setVelocity(0, 110); setAngularVelocity(90)`.
  - **함정**: 풀에서 재사용된 스프라이트는 이전 텍스처·data 를 갖고 있으므로 spawn 때 반드시 `setTexture`·`setData('kind')` 를 다시 설정.
- `onPlayerGetPowerup`: `const r = applyPowerup({ powerLevel, rapidFireUntilMs, health }, powerup.getData('kind') as PowerupKind, now)`; run 의 세 필드 갱신; `this.hud.flash(r.message)`.
- 보호막 원: 필드 `private shieldRing!: Phaser.GameObjects.Arc;` create 에서 `this.add.circle(0, 0, 20).setStrokeStyle(2, COLORS.shield, 0.9).setDepth(11).setVisible(false)`; update 마지막에 `setPosition(player.x, player.y).setVisible(this.run.health.shield)`.
- `damagePlayer`: `applyHit` 결과에 `shieldBroken` 이면 `this.hud.flash('SHIELD BREAK')` + 카메라 흔들림 없이(작은 연출만) — `this.cameras.main.flash(120, 79, 195, 247)`.
- HUD `powerText`: `lv >= MAX_POWER_LEVEL ? 'Lv MAX' : 'Lv ' + lv`, 연사 중(`run.elapsedMs < run.rapidFireUntilMs`)이면 뒤에 `' ⚡'`.

### I05. 테스트

- Related Files:
  - `app/test/logic/weapon.test.ts` :: 전체 재작성; modify
  - `app/test/logic/powerups.test.ts` :: new
  - `app/test/logic/playerHealth.test.ts` :: 보호막 케이스 추가, `createHealth()` 기대값에 `shield:false`; modify

#### Details
- weapon: Lv1..20 탄 수 = `[1,2,3,4,5, 2,4,6,8,10, 5,6,7,8,9, 10,12,14,16,18]`; Lv5 각도 `[-12,-6,0,6,12]`; Lv7 offsetX 집합 `{-10,10}`; Lv11 각도 `[-30,-15,0,15,30]`; Lv15 최소/최대 각 -30/30; Lv1 interval 250, Lv20 140, 단조 비증가; 0/NaN→Lv1, 99→Lv20; `getWeaponSpec(3) === getWeaponSpec(3)`(캐시); `fireIntervalMs(20,true) === 84`.
- powerups: `pickPowerupKind` 경계 0→power, 0.5999→power, 0.6→shield, 0.8499→shield, 0.85→heal; `shouldDropPowerup(0.119)` true/0.12 false; power Lv19→20 'POWER UP!'; Lv20 → rapidFireUntilMs = now+5000 'RAPID FIRE!'; 이미 연사 중 다시 먹으면 now+5000 으로 덮어씀; shield 설정; heal hp2→3 'HP +1', hp3 → 'HP FULL'; 입력 불변.
- playerHealth: 보호막 있는 상태에서 피격 → hp 그대로, shield false, shieldBroken true, invincibleUntil now+1000; 그 직후(무적 중) 재피격 무시; 무적 해제 후 피격 → hp-1.

## Acceptance Criteria
- [ ] 개발 콘솔로 `run.powerLevel` 을 1·6·11·16·20 으로 바꾸면 표의 패턴(1줄/2줄/부채꼴/부채꼴 2줄)이 보임
- [ ] 파워업 3종이 색으로 구분되어 떨어지고 효과·메시지가 맞음, 보호막 원 표시 후 피격 시 사라지고 체력 유지
- [ ] Lv20 에서 P 획득 시 'RAPID FIRE!' + HUD '⚡' 5초, 발사 속도 증가
- [ ] Lv20 연속 사격 중 60 FPS 유지(`__SKY_GAME__.loop.actualFps`)
- [ ] 테스트·타입 검사·빌드 통과

## Validation
- `npm --prefix app test` — weapon/powerups/playerHealth 포함 전체 PASS
- `npm --prefix app run typecheck && npm --prefix app run build` — 성공
- `grep -rn "WEAPON_TABLE\|POWERUP_DROP_CHANCE" app/src/logic/weapon.ts` — 출력 없음

## Commit Message
```text
feat(weapon): add 20 weapon levels and shield/heal powerups

Plan: 2026-11-28-difficulty-enemies-boss
Phase: P01-combat-expansion
Task: T02-weapon-and-powerups

- generate narrow, double, fan and double-fan patterns for levels 1-20
- add power/shield/heal drops with weighted pick and rapid fire at max level
- show shield ring and raise the player bullet pool to 600
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
