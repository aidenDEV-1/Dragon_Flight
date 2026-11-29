# Task: T02 펫(Lv17–21) + 플레이어 유도탄

## Status: pending

## Goal
무기 Lv17 이상에서 기체 왼쪽에 작은 펫이 따라다니며 1초마다 `getWeaponSpec(lv).petMissiles`(1–5)발의 유도탄을 쏜다. 유도탄은 가장 가까운 비-저격형 적(없으면 보스, 둘 다 없으면 직진)을 향해 선회하고 피해 1.5를 준다.

## Decision Summary
- D04: 펫 위치(좌측 24px, 아래 10px), 1초 간격, 발 수 = lv-16, 피해 1.5, 저격형은 목표 제외, 펫 피격 판정 없음.
- 유도탄은 **playerBullets 그룹**에 넣어 기존 적/보스 overlap·화면 밖 회수를 그대로 재사용한다(새 그룹·콜라이더 불필요). 구분은 `getData('homing')`.

## Implementation

### I01. 펫 규칙 (순수)

- Related Files:
  - `app/src/logic/pet.ts` :: `PET`, `petFollow`, `pickHomingTarget`, `petVolleyAngles`; new

#### Details
- ```ts
  // Pure: must not import phaser.
  export const PET = {
    offsetX: -24,
    offsetY: 10,
    followPerSec: 10,      // lerp rate: pos += (target - pos) * min(1, followPerSec * dt/1000)
    volleyIntervalMs: 1000,
    missileSpeed: 420,     // px/s
    missileTurnRadPerSec: 5,
    missileDamage: 1.5,
    spreadDeg: 30,         // total launch spread of one volley
  } as const;

  export interface Point { x: number; y: number }

  /** Next pet position, eased toward the slot beside the player. */
  export function petFollow(pet: Point, player: Point, dtMs: number): Point;

  /** Launch angles (radians, -π/2 = up) for n missiles, evenly spread over PET.spreadDeg; n=1 → [-π/2]. */
  export function petVolleyAngles(n: number): number[];

  /** Nearest candidate by squared distance; null when the list is empty. */
  export function pickHomingTarget<T extends Point>(from: Point, candidates: readonly T[]): T | null;
  ```
- `petVolleyAngles(n)`: n ≤ 0 → []; n=1 → [-π/2]; 그 외 `-π/2 + toRad(-spread/2 + i*spread/(n-1))`.

### I02. GameScene 통합

- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.Pet: 'pet'`, `TextureKeys.PetMissile: 'bullet-pet-missile'`; modify
  - `app/src/scenes/BootScene.ts` :: 펫(14×14, 하늘색 `0x80deea` 원 + 흰 점 눈 1개), 펫 유도탄(6×12, `0x80deea` 삼각형 코가 위, 흰 꼬리) 텍스처; modify
  - `app/src/scenes/GameScene.ts` :: 필드 `pet`, `nextPetVolleyAtMs`, 메서드 `updatePet`, `firePetVolley`, `updatePlayerHoming`; modify

#### Details
- 필드(create 에서 초기화):
  ```ts
  private pet!: Phaser.GameObjects.Image;   // plain image: no body (pet cannot be hit)
  private nextPetVolleyAtMs!: number;
  // create():
  this.pet = this.add.image(this.player.x + PET.offsetX, this.player.y + PET.offsetY, TextureKeys.Pet).setDepth(9).setVisible(false);
  this.nextPetVolleyAtMs = 0;
  ```
- update() 에서 `this.updateMovement()` 다음, 자동 발사 블록 다음에 `this.updatePet(dt)` 호출, `this.updateHomingBullets(dt)` 옆에 `this.updatePlayerHoming(dt)` 호출.
- `updatePet(dt)`:
  1. `const spec = getWeaponSpec(this.run.powerLevel);` `if (spec.petMissiles === 0) { this.pet.setVisible(false); return; }`
  2. 처음 보일 때(이전 invisible) 위치를 슬롯으로 즉시 이동 후 visible.
  3. `const p = petFollow(this.pet, this.player, dt); this.pet.setPosition(p.x, p.y);`
  4. `if (now >= this.nextPetVolleyAtMs) { this.firePetVolley(spec.petMissiles); this.nextPetVolleyAtMs = now + PET.volleyIntervalMs; }`
- `firePetVolley(n)`: `petVolleyAngles(n)` 각각에 대해 playerBullets.get() →
  ```ts
  bullet.enableBody(true, this.pet.x, this.pet.y - 6, true, true);
  bullet.setTexture(TextureKeys.PetMissile).setRotation(angle + Math.PI / 2);
  bullet.setBodySize(bullet.width, bullet.height, true);
  bullet.setData('shot', { damage: PET.missileDamage, pierce: false, hitIds: null, hitBoss: false } satisfies ShotData);
  bullet.setData('homing', { untilMs: Infinity, turnRadPerSec: PET.missileTurnRadPerSec, heading: angle, speed: PET.missileSpeed } satisfies HomingData);
  bullet.setVelocity(Math.cos(angle) * PET.missileSpeed, Math.sin(angle) * PET.missileSpeed);
  ```
- `updatePlayerHoming(dt)`: 매 프레임 후보 목록 1회 생성 — `const targets = (this.enemies.getChildren() as Sprite[]).filter(e => e.active && e.y > 0 && getEnemyState(e).kind !== 'sniper');` 비어 있으면 보스(`this.boss && !this.boss.isEntering(now) ? [this.boss.sprite] : []`).
  - 각 활성 playerBullet 중 `homing` 이 있는 것만: `const t = pickHomingTarget(bullet, targets); if (!t) continue;` (목표 없으면 현재 heading 으로 직진) → `h.heading = steerHeading(h.heading, angleTo(bullet, t), (h.turnRadPerSec*dt)/1000)`; 속도·rotation(`heading + π/2`) 갱신.
- **주의**: T01 의 `fireWeapon` 이 `setData('homing', null)` 로 리셋하므로 일반 탄이 유도탄 데이터를 물려받지 않는다. 반대로 `firePetVolley` 는 texture 를 반드시 PetMissile 로 덮어쓴다.
- 펫은 게임오버 시 그대로 둔다(physics.pause 로 멈춤). create() 에서 새로 만들므로 재시작 누수 없음.

### I03. 테스트
- Related Files:
  - `app/test/logic/pet.test.ts`; new
#### Details
- `petFollow`: dt=0 → 위치 불변; dt=1000 → 정확히 슬롯 (player.x-24, player.y+10); dt=50 → 절반(0.5) 이동.
- `petVolleyAngles`: n=0 → [], n=1 → [-π/2], n=5 → 길이 5, 첫/끝이 -π/2∓15°, 대칭.
- `pickHomingTarget`: 빈 배열 → null, 가장 가까운 것 반환, 동률이면 앞의 것.
- e2e(`app/e2e/weapon-powerups.mjs` 에 추가): `powerLevel=21`, 1.2초 후 `s.pet.visible === true` 이고 `homing` 데이터가 있는 활성 탄 ≥ 5; `powerLevel=16` 으로 내리면 다음 프레임 `pet.visible === false`.

## Acceptance Criteria
- [ ] Lv16 이하에서 펫이 보이지 않고, Lv17–21 에서 펫이 기체 왼쪽에 부드럽게 따라붙음
- [ ] 1초마다 (lv-16)발 유도탄 발사, 비-저격형 적 → 보스 순으로 추적
- [ ] 유도탄 피해 1.5, 적/보스 명중 시 소멸
- [ ] 일반 탄이 유도 동작을 하지 않음(풀 재사용 회귀 없음)

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test` — PASS
- `npm --prefix app run build` — 성공
- (dev 서버) `npm --prefix app run e2e -- weapon-powerups combat` — PASS

## Commit Message
```text
feat(weapon): add a pet that fires homing missiles from Lv17

Plan: 2026-11-29-weapon-dash-coins
Phase: P01-weapon-dash-coins
Task: T02-pet-homing

- pet follows the player's left side and fires (lv-16) missiles every second
- missiles steer to the nearest non-sniper enemy, then the boss; 1.5 damage
- missiles reuse the player bullet pool, overlaps and offscreen recycling
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
