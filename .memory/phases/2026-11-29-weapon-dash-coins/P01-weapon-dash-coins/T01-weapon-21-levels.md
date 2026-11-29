# Task: T01 직선 탄 + 21단계 성장표 + 탄별 피해/관통

## Status: done

## Goal
플레이어 무기를 결정 D02·D03 의 21단계 표로 교체한다. 모든 탄은 위로 직진(0°)하고, 레벨에 따라 줄 수·탄 모양(일반/초승달)·폭·색·탄당 피해·관통 여부가 달라진다. 초승달 탄은 적을 관통하되 같은 적·보스는 탄당 1회만 때린다. 화면에서 Lv1/6/8/9/14/16/21 탄 모양이 서로 구분된다.

## Decision Summary
- D02: angleDeg 항상 0, 줄 간격 10px 대칭, 기체 수평 속도 상속 없음.
- D03: MAX_POWER_LEVEL 21, 발사 간격 `round(250 - (lv-1)*110/20)`, 초승달 관통 + 피해 3.0 시작, Lv21 P → 5초 연사(기존 로직 유지).
- 펫(Lv17–21)은 T02 범위. 이 Task 에서는 `WeaponSpec.petMissiles` 값만 계산해 둔다.

## Implementation

### I01. 무기 규칙 재작성

- Related Files:
  - `app/src/logic/weapon.ts` :: `ShotSpec`, `BulletLook`, `WeaponSpec`, `getWeaponSpec`, `nextPowerLevel`, `fireIntervalMs`, 상수; modify (기존 `narrow`/`fan`/`twoRows`/`NARROW_STEP_DEG`/`FAN_TOTAL_DEG`/`DOUBLE_ROW_OFFSET_X` 삭제)

#### Details
- **Signatures & Types**:
  ```ts
  // Pure rules: must not import phaser.
  export type BulletLook = 'bolt4' | 'bolt5' | 'bolt6' | 'bolt7' | 'crescent' | 'crescentSky' | 'crescentViolet' | 'crescentGold';

  /** All shots fly straight up; offsetX is relative to the player's x. */
  export interface ShotSpec { offsetX: number }

  export interface WeaponSpec {
    intervalMs: number;
    shots: readonly ShotSpec[];
    look: BulletLook;
    /** damage per bullet (fractional allowed) */
    damage: number;
    /** crescent bullets pass through enemies, hitting each target once */
    pierce: boolean;
    /** pet homing missiles per volley (0 below Lv17) — used by T02 */
    petMissiles: number;
  }

  export const MIN_POWER_LEVEL = 1;
  export const MAX_POWER_LEVEL = 21;
  export const PLAYER_BULLET_SPEED = 600; // px/s (unchanged)
  export const LINE_SPACING_PX = 10;
  export const RAPID_FIRE_INTERVAL_FACTOR = 0.6;
  export const PET_START_LEVEL = 17;

  export function getWeaponSpec(level: number): WeaponSpec; // memoized: same object per level
  export function nextPowerLevel(level: number): number;    // min(21, clamp(level)+1)
  export function fireIntervalMs(level: number, rapid: boolean): number; // unchanged formula shape
  ```
- **Data (레벨 → 스펙) — 정확히 이 표대로**:

  | lv | lines | look | damage | pierce | petMissiles |
  | :-- | :-- | :-- | :-- | :-- | :-- |
  | 1–5 | lv | bolt4 | 1.0 | false | 0 |
  | 6 | 5 | bolt5 | 1.2 | false | 0 |
  | 7 | 5 | bolt6 | 1.4 | false | 0 |
  | 8 | 5 | bolt7 | 1.6 | false | 0 |
  | 9–13 | lv-8 | crescent | 3.0 | true | 0 |
  | 14 | 5 | crescentSky | 3.5 | true | 0 |
  | 15 | 5 | crescentViolet | 4.0 | true | 0 |
  | 16 | 5 | crescentGold | 4.5 | true | 0 |
  | 17–21 | 5 | crescentGold | `round1(4.5 + (lv-16)*0.2)` → 4.7/4.9/5.1/5.3/5.5 | true | lv-16 |

  - `round1(x) = Math.round(x * 10) / 10` (부동소수 오차 방지: 4.7 이 4.699999 가 되지 않게).
  - shots: `lines` 개, `offsetX = (i - (lines - 1) / 2) * LINE_SPACING_PX` (i=0..lines-1). 예: 5줄 → [-20,-10,0,10,20], 2줄 → [-5,5].
  - `intervalMs = Math.round(250 - ((lv - 1) * 110) / 20)` → Lv1 250, Lv11 195, Lv21 140. 단조 비증가.
- **Execution Flow**:
  1. `clampLevel`: 기존 함수 유지(NaN→1, trunc, [1,21]).
  2. `buildSpec(lv)` 가 위 표로 객체 생성, `Map<number, WeaponSpec>` 캐시.
  3. `fireIntervalMs(level, rapid) = rapid ? round(base*0.6) : base` (Lv21 → 140 / 84).

### I02. 텍스처 8종

- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys`; modify — 추가: `PlayerBolt5: 'bullet-player-5'`, `PlayerBolt6: 'bullet-player-6'`, `PlayerBolt7: 'bullet-player-7'`, `Crescent: 'bullet-crescent'`, `CrescentSky: 'bullet-crescent-sky'`, `CrescentViolet: 'bullet-crescent-violet'`, `CrescentGold: 'bullet-crescent-gold'` (기존 `PlayerBullet` 은 bolt4 로 계속 사용)
  - `app/src/config/constants.ts` :: `COLORS`; modify — 추가 `crescent: 0xfff59d`, `crescentSky: 0x4fc3f7`, `crescentViolet: 0xb388ff`, `crescentGold: 0xffc107`
  - `app/src/scenes/BootScene.ts` :: `TEXTURES` 배열; modify

#### Details
- bolt: 폭 w(5/6/7) × 높이 14.
  ```ts
  g.fillStyle(COLORS.playerBullet); g.fillRect(0, 0, w, 14);
  g.fillStyle(0xffffff, 0.8); g.fillRect(Math.floor(w / 2), 2, 1, 10); // bright core line
  ```
- crescent: 폭 W(14/16/18/20) × 높이 10, 위로 볼록한 초승달(두께 약 3px). Graphics 는 구멍을 뚫을 수 없으므로 **바깥 호 → 안쪽 호(역방향)** 를 하나의 경로로 채운다:
  ```ts
  const r = W / 2;
  g.fillStyle(color);
  g.beginPath();
  g.arc(r, 10, r, Math.PI, Math.PI * 2, false);          // outer arc, left → right over the top
  g.arc(r, 12, r - 3, Math.PI * 2, Math.PI, true);        // inner arc back, right → left
  g.closePath();
  g.fillPath();
  g.lineStyle(1, 0xffffff, 0.6);
  g.beginPath(); g.arc(r, 10, r - 0.5, Math.PI, Math.PI * 2, false); g.strokePath(); // bright rim
  ```
  - 폭/색: crescent 14/`COLORS.crescent`, crescentSky 16/`COLORS.crescentSky`, crescentViolet 18/`COLORS.crescentViolet`, crescentGold 20/`COLORS.crescentGold`.
  - 같은 모양이 4번 반복되므로 BootScene 에 `crescentTexture(key, W, color): TextureSpec` 헬퍼를 두고 배열에 4개 넣는다(bolt 도 `boltTexture(key, w)` 헬퍼).
  - 육안 확인 필요: 스크린샷에서 초승달 모양이 보이는지.

### I03. GameScene 발사·피격

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `fireWeapon`, `onBulletHitEnemy`, `onBulletHitBoss`, `PLAYER_BULLET_POOL`, 신규 `BULLET_TEXTURES`, 신규 타입 `ShotData`; modify

#### Details
- ```ts
  import { type BulletLook, fireIntervalMs, getWeaponSpec, PLAYER_BULLET_SPEED } from '../logic/weapon';
  const BULLET_TEXTURES: Record<BulletLook, string> = {
    bolt4: TextureKeys.PlayerBullet, bolt5: TextureKeys.PlayerBolt5, bolt6: TextureKeys.PlayerBolt6, bolt7: TextureKeys.PlayerBolt7,
    crescent: TextureKeys.Crescent, crescentSky: TextureKeys.CrescentSky, crescentViolet: TextureKeys.CrescentViolet, crescentGold: TextureKeys.CrescentGold,
  };
  /** stored on each player bullet via setData('shot', ...) */
  interface ShotData { damage: number; pierce: boolean; hitIds: Set<number> | null; hitBoss: boolean }
  ```
- `PLAYER_BULLET_POOL` 600 → 300 (최대 5줄×~7발/초×1.4초 체공 ≈ 50 + 펫 여유). 주석 "Lv21: 5 lines + pet missiles".
- `fireWeapon()`:
  ```ts
  const spec = getWeaponSpec(this.run.powerLevel);
  const texture = BULLET_TEXTURES[spec.look];
  for (const shot of spec.shots) {
    const bullet = this.playerBullets.get() as Sprite | null;
    if (!bullet) return;
    bullet.enableBody(true, this.player.x + shot.offsetX, this.player.y - 18, true, true);
    // pooled: reset texture, body, rotation and per-shot data every time
    bullet.setTexture(texture).setRotation(0);
    bullet.setBodySize(bullet.width, bullet.height, true);
    bullet.setData('shot', { damage: spec.damage, pierce: spec.pierce, hitIds: spec.pierce ? new Set<number>() : null, hitBoss: false } satisfies ShotData);
    bullet.setData('homing', null); // T02 uses this; never inherit
    bullet.setVelocity(0, -PLAYER_BULLET_SPEED);
  }
  ```
- `onBulletHitEnemy(bulletObj, enemyObj)`:
  1. `if (!bullet.active || !enemy.active) return;`
  2. `const shot = bullet.getData('shot') as ShotData; const st = getEnemyState(enemy);` (import `getEnemyState` from `../entities/world`)
  3. pierce: `if (shot.hitIds) { if (shot.hitIds.has(st.spawnId)) return; shot.hitIds.add(st.spawnId); } else bullet.disableBody(true, true);`
  4. `if (onEnemyBulletHit(this.world, enemy, shot.damage)) this.killEnemy(enemy);`
- `onBulletHitBoss(bullet)`:
  1. `if (!bullet.active || !this.boss) return; const shot = bullet.getData('shot') as ShotData;`
  2. `if (shot.pierce) { if (shot.hitBoss) return; shot.hitBoss = true; } else bullet.disableBody(true, true);`
  3. 등장 중이면 return; `chargeUlt(ULT_PER_BOSS_HIT)` 후 `this.onBossDamaged(this.boss.hit(shot.damage, now));`
- 관통 탄은 화면 밖에서 `recycleOffscreen` 으로만 회수된다(변경 없음).

### I04. HUD 레벨 표기
- `app/src/ui/Hud.ts` 는 `MAX_POWER_LEVEL` 을 import 하므로 자동으로 21 에서 `Lv MAX`. 변경 없음(확인만).

### I05. 유닛 테스트·e2e 갱신

- Related Files:
  - `app/test/logic/weapon.test.ts`; modify (전면 재작성)
  - `app/test/logic/powerups.test.ts`; modify — `target(19)→20` 기대값을 `target(20)→21`, 연사 테스트 `target(20)` → `target(21)`
  - `app/e2e/weapon-powerups.mjs`; modify
  - `app/e2e/combat.mjs` 섹션 8; modify
  - `app/e2e/boss-gunship.mjs`; read-only (powerLevel 8 사용 — 새 표에서도 유효, 변경 불필요)

#### Details
- weapon.test.ts 케이스:
  - 줄 수: `Array.from({length:21},(_,i)=>getWeaponSpec(i+1).shots.length)` = `[1,2,3,4,5,5,5,5,1,2,3,4,5,5,5,5,5,5,5,5,5]`
  - 모든 레벨 offsetX 합 = 0 (대칭), 5줄 offsetX = [-20,-10,0,10,20], 2줄 = [-5,5]
  - look: lv1 bolt4, 6 bolt5, 8 bolt7, 9 crescent, 14 crescentSky, 15 crescentViolet, 16/21 crescentGold
  - damage: lv5 1, lv6 1.2, lv8 1.6, lv9 3, lv14 3.5, lv16 4.5, lv17 4.7, lv21 5.5
  - pierce: lv8 false, lv9 true
  - petMissiles: lv16 0, lv17 1, lv21 5
  - interval: lv1 250, lv21 140, 단조 비증가
  - clamp: 0/NaN → lv1 객체, 99 → lv21 객체; memo 동일 참조
  - `nextPowerLevel(20)=21`, `nextPowerLevel(21)=21`; `fireIntervalMs(21,false)=140`, `(21,true)=84`
- weapon-powerups.mjs: 레벨 루프를 `[1, 6, 9, 14, 21]`, 기대 줄 수 `{1:1, 6:5, 9:1, 14:5, 21:5}`; 추가 체크 — 활성 탄 전부 `body.velocity.x === 0`(직선), Lv9 이후 탄 텍스처 키가 `bullet-crescent*`. 연사 pickup 전 `s.run.powerLevel = 21` 로 맞추기(기존엔 루프 마지막 20 이었음). FPS 체크를 `Lv21 fps`(powerLevel 21)로.
- combat.mjs 섹션 8: `powerLevel = 21`, 체크명 `'8 Lv21 fires 5 per shot, P at max → rapid fire'`, 조건 `shots > 0 && shots % 5 === 0 && rapid > 4000`. (T02 이후 펫 유도탄이 섞이면 % 5 가 깨질 수 있으므로 탄 카운트는 `s.playerBullets.getChildren().filter(b => b.active && !b.getData('homing')).length` 로 센다.)

## Acceptance Criteria
- [ ] 모든 레벨에서 탄의 수평 속도가 0이고 줄 간격 10px 대칭
- [ ] 레벨별 줄 수·look·피해·관통이 표와 일치(유닛 테스트)
- [ ] 초승달 탄이 적을 관통하며 같은 적을 두 번 때리지 않음, 보스도 탄당 1회
- [ ] Lv21 에서 P 획득 시 5초 연사, HUD `Lv MAX ⚡`
- [ ] 화면에서 bolt 굵기 증가와 초승달 4색이 구분됨(e2e 스크린샷 육안 확인)

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test` — 전체 PASS
- `npm --prefix app run build` — 타입체크·빌드 성공
- (dev 서버 실행 중) `npm --prefix app run e2e -- weapon-powerups combat boss-gunship` — PASS, 스크린샷 `app/e2e/out/weapon-powerups-lv*.png` 확인

## Commit Message
```text
feat(weapon): straight shots with a 21-level table, thicker bolts and piercing crescents

Plan: 2026-11-29-weapon-dash-coins
Phase: P01-weapon-dash-coins
Task: T01-weapon-21-levels

- all player bullets fly straight up; lines spaced 10px around the ship
- Lv1-8 bolts thicken with damage 1.0-1.6, Lv9-21 piercing crescents 3.0-5.5 with colour tiers
- per-bullet damage/pierce data; each crescent hits an enemy or the boss once
- update weapon unit tests and e2e suites for the new table
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
