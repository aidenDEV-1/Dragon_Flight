# Task: T03 모든 펫 적 방향 직선 사격 · 펫 진화의 두 번째 펫

## Status: done

## Goal
Lv17 이상의 펫은 지금 유도탄을 쏜다. 이를 **가장 가까운 적을 향해 직선 탄**을 쏘는 방식으로 바꾼다. 메인 기체처럼 총을 쏘는 느낌이다.

펫 진화(T02의 `run.evolution === 'pet'`)를 골랐다면, Lv22~24에 기체 **오른쪽**에 두 번째 펫이 생긴다. 두 번째 펫은 3 / 4 / 5발을 쏘고, 첫 펫과 0.5초 엇갈린다.

## Decision Summary
- **D03 조준·발사:**
  - 대상은 무적 레이저 저격형을 뺀 가장 가까운 적이다. 적이 없으면 보스, 보스도 없으면 위쪽(−π/2)을 쏜다.
  - 요새 모브(drone)는 처치할 수 있으므로 대상에 포함한다.
  - 발수(`petShots`)만큼 조준각 중심 16° 부채꼴로 퍼뜨린다.
  - 탄속 600px/s, 피해 1.5(기존 유도탄과 같음), 1초 간격.
- **유도 제거:** 플레이어 유도탄 코드(`updatePlayerHoming`, `pickHomingTarget`, `petVolleyAngles`, `PET.missile*`)를 제거한다. 적 유도 미사일(`HomingData`, `updateHomingBullets`)은 유지한다.
- **탄 구분 표시:** 펫 탄은 `setData('pet', true)`로 표시하고, 메인 탄은 `false`로 표시한다. e2e가 지금 `getData('homing')`으로 펫 탄을 구분하므로 함께 바꾼다.
- **선행 조건:** T02 완료(`WeaponSpec.pet2Shots`, `run.evolution`, `getWeaponSpec(level, evolution)`).

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/pet.ts` :: `PET`, `petFollow`, `petAimAngles`(신규), `pickPetTarget`(이름 변경); modify
  - `app/src/logic/weapon.ts` :: `WeaponSpec.petMissiles` → `petShots`(이름 변경); modify
#### Details
- `pet.ts`:
  ```ts
  export const PET = {
    offsetX: -24,
    offsetY: 10,
    /** second pet (pet evolution) sits on the other side */
    pet2OffsetX: 24,
    followPerSec: 10,
    volleyIntervalMs: 1000,
    /** second pet fires this long after the first so volleys alternate */
    pet2DelayMs: 500,
    shotSpeed: 600, // px/s
    shotDamage: 1.5,
    /** total spread of one aimed volley */
    spreadDeg: 16,
  } as const;
  ```
  - `petFollow(pet, player, dtMs, offsetX = PET.offsetX)`: 네 번째 인자를 추가하고, `tx = player.x + offsetX`로 계산한다.
  - `petVolleyAngles`를 삭제하고 대신 추가한다.
    ```ts
    /** n shot angles (radians) fanned around `aim` over PET.spreadDeg. */
    export function petAimAngles(n: number, aim: number): number[] {
      if (n <= 0) return [];
      if (n === 1) return [aim];
      const spread = (PET.spreadDeg * Math.PI) / 180;
      return Array.from({ length: n }, (_, i) => aim - spread / 2 + (i * spread) / (n - 1));
    }
    ```
  - `pickHomingTarget`는 `pickPetTarget`으로 이름만 바꾼다(본문 동일).
- `weapon.ts`: `WeaponSpec.petMissiles`를 `petShots`로 바꾼다. 주석은 `/** first pet's shots per volley (0 below Lv17) */`다.
  - `buildSpec`의 `petMissiles: 0`, `petMissiles: lv - (PET_START_LEVEL - 1)`도 이름을 바꾼다.
  - 다른 사용처는 `grep -rn "petMissiles" app/src app/test`로 찾는다.

### I02. 텍스처
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.PetMissile` → `PetShot: 'bullet-pet-shot'`; modify (이름과 값 모두 교체)
  - `app/src/scenes/BootScene.ts` :: 기존 `TextureKeys.PetMissile` 항목; modify
#### Details
- 기존 펫 미사일 항목(주석 `// nose points up; rotate by (heading + π/2)`)을 다음으로 교체한다.
  ```ts
  {
    // pet shot: slim cyan bolt pointing up; rotate by (angle + π/2)
    key: TextureKeys.PetShot,
    width: 6,
    height: 14,
    draw: (g) => {
      g.fillStyle(COLORS.pet, 1);
      g.fillRect(1, 0, 4, 14);
      g.fillStyle(0xffffff, 0.9);
      g.fillRect(2.5, 1, 1, 12);
    },
  },
  ```

### I03. GameScene
- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드 `pet2`, `nextPet2VolleyAtMs`, `create`, `fireWeapon`, `updatePet`, `firePetVolley`, `updatePlayerHoming`(삭제), `homingTargets` → `petTargets`, `update`; modify
#### Details
- 필드: `private pet2!: Phaser.GameObjects.Image;`, `private nextPet2VolleyAtMs!: number;`
- `create()`: 기존 `this.pet = ...` 다음에 추가한다.
  ```ts
  this.pet2 = this.add.image(this.player.x + PET.pet2OffsetX, this.player.y + PET.offsetY, TextureKeys.Pet).setDepth(9).setVisible(false);
  this.nextPet2VolleyAtMs = 0;
  ```
- `fireWeapon()`: 탄 데이터 설정부 `bullet.setData('homing', null);` 다음에 `bullet.setData('pet', false);`를 추가한다.
- `updatePet(dt)`를 교체한다.
  ```ts
  private updatePet(dt: number): void {
    const spec = getWeaponSpec(this.run.powerLevel, this.run.evolution);
    const now = this.run.elapsedMs;
    this.nextPetVolleyAtMs = this.updateOnePet(this.pet, PET.offsetX, spec.petShots, this.nextPetVolleyAtMs, 0, dt, now);
    this.nextPet2VolleyAtMs = this.updateOnePet(this.pet2, PET.pet2OffsetX, spec.pet2Shots, this.nextPet2VolleyAtMs, PET.pet2DelayMs, dt, now);
  }

  /** Shows/moves one pet and fires its aimed volley; returns its next volley time. */
  private updateOnePet(pet: Phaser.GameObjects.Image, offsetX: number, shots: number, nextAt: number, delayMs: number, dt: number, now: number): number {
    if (shots === 0) {
      pet.setVisible(false);
      return nextAt;
    }
    if (!pet.visible) {
      // appear right at the slot instead of flying in from a stale position
      pet.setPosition(this.player.x + offsetX, this.player.y + PET.offsetY).setVisible(true);
      nextAt = Math.max(nextAt, now + delayMs);
    }
    const p = petFollow(pet, this.player, dt, offsetX);
    pet.setPosition(p.x, p.y);
    if (now < nextAt) return nextAt;
    this.firePetVolley(pet, shots, now);
    return now + PET.volleyIntervalMs;
  }
  ```
- `firePetVolley`를 교체한다.
  ```ts
  /** Aimed straight shots at the nearest damageable enemy (else the boss, else straight up). */
  private firePetVolley(pet: Phaser.GameObjects.Image, n: number, now: number): void {
    const target = pickPetTarget(pet, this.petTargets(now));
    const aim = target ? angleTo(pet, target) : -Math.PI / 2;
    for (const angle of petAimAngles(n, aim)) {
      const bullet = this.playerBullets.get() as Sprite | null;
      if (!bullet) return;
      bullet.enableBody(true, pet.x, pet.y - 6, true, true);
      bullet.setTexture(TextureKeys.PetShot).setRotation(angle + Math.PI / 2);
      (bullet.body as Phaser.Physics.Arcade.Body).setCircle(3, 0, 4); // round hitbox: arcade bodies do not rotate
      const shot: ShotData = { damage: PET.shotDamage, pierce: false, hitIds: null, hitBoss: false, color: COLORS.pet };
      bullet.setData('shot', shot);
      bullet.setData('homing', null);
      bullet.setData('pet', true);
      bullet.setVelocity(Math.cos(angle) * PET.shotSpeed, Math.sin(angle) * PET.shotSpeed);
    }
  }
  ```
  - **풀 재사용 주의:** `setCircle`을 쓴 탄이 다음에 메인 탄으로 재사용되면 `fireWeapon`이 `setBodySize(..., true)` 또는 크레센트용 `setSize` + `setOffset`으로 덮어쓴다. 그런데 Arcade Body의 `isCircle`이 남을 수 있다.
    - 실행자는 `fireWeapon`의 body 설정 **앞**에 `(bullet.body as Phaser.Physics.Arcade.Body).isCircle = false;`를 넣는다.
    - `setSize`가 `isCircle`을 자동으로 false로 만드는지는 Phaser 3.90 소스(`Body.setSize`)를 보고 판단한다. 자동으로 꺼진다면 이 줄은 넣지 않는다.
- `updatePlayerHoming`과 `update()`의 호출(`this.updatePlayerHoming(dt);`)을 삭제한다.
- `homingTargets(now)`의 이름을 `petTargets(now)`로 바꾼다(본문 동일: `!isInvulnerableKind`로 레이저 저격형 제외, 적이 없으면 보스).
- import 정리:
  - `../logic/pet`에서 `PET, petAimAngles, petFollow, pickPetTarget`
  - `steerHeading`은 `updateHomingBullets`(적 미사일)에서 계속 쓰므로 유지한다.
  - `HomingData`도 적 미사일에서 쓰므로 유지한다.

### I04. 테스트 · e2e
- Related Files:
  - `app/test/logic/pet.test.ts`; modify
    - `petVolleyAngles` 테스트 → `petAimAngles`로 교체한다.
      - `(0, a)` → `[]`, `(1, 0.3)` → `[0.3]`
      - `(5, aim)`: 첫·끝 각 차이가 16°(라디안), 중앙값이 `aim`이다.
    - `pickHomingTarget` → `pickPetTarget`로 이름을 바꾼다.
    - `petFollow`에 offsetX 인자 케이스를 추가한다. 오른쪽 슬롯으로 수렴(`dt` 큰 값에서 `x = player.x + 24`)하는지 확인한다.
  - `app/test/logic/weapon.test.ts`; modify — `petMissiles` → `petShots`(16→0, 17→1, 21→5)
  - `app/e2e/weapon-powerups.mjs`; modify
    - 10행 부근 `!b.getData('homing')` → `!b.getData('pet')`(메인 탄만 집계)
    - 22행 부근 펫 체크: `missiles: s.playerBullets.getChildren().filter((b) => b.active && b.getData('homing')).length` → `shots: ...filter((b) => b.active && b.getData('pet')).length, homing: s.playerBullets.getChildren().some((b) => b.active && b.getData('pet') && b.getData('homing'))`
      - 체크 조건 `pet.missiles >= 5` → `pet.shots >= 5 && pet.homing === false`
      - 이름: `'pet at Lv21 fires aimed straight shots, hidden at Lv16'`
    - 펫 체크 다음에 조준 체크와 두 번째 펫 체크를 추가한다.
      ```js
      // pets aim at the nearest enemy: one enemy on the far left → pet shots fly left
      const aimed = await t.page.evaluate(async () => {
        const s = window.__SKY_GAME__.scene.getScene('Game');
        s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
        s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
        s.run.spawnAccumulatorMs = -1e12;
        const mod = await import('/src/entities/enemies.ts');
        const e = mod.spawnShip(s.world, 'defender', { x: 40, y: 300 });
        e.setVelocity(0, 0);
        s.nextPetVolleyAtMs = 0;
        return 1;
      });
      await t.sleep(150);
      const petVx = await t.game((s) => s.playerBullets.getChildren().filter((b) => b.active && b.getData('pet')).map((b) => Math.round(b.body.velocity.x)));
      t.check('pet shots aim at the nearest enemy (left)', petVx.length >= 5 && petVx.every((vx) => vx < 0), petVx);
      // pet evolution: a second pet on the right with 3 shots at Lv22
      await t.game((s) => { s.run.evolution = 'pet'; s.run.powerLevel = 22; return 1; });
      await t.sleep(1200);
      const pet2 = await t.game((s) => ({ visible: s.pet2.visible, dx: Math.round(s.pet2.x - s.player.x) }));
      await t.page.screenshot({ path: `${OUT}/weapon-powerups-pet2.png` });
      t.check('pet evolution adds a second pet on the right', pet2.visible && Math.abs(pet2.dx - 24) < 8, pet2);
      await t.game((s) => { s.run.powerLevel = 21; s.run.spawnAccumulatorMs = 0; return 1; });
      ```
      - `aimed` 블록 뒤에 자연 스폰을 다시 켠다(`spawnAccumulatorMs = 0`). 위 마지막 줄에서 한다.
      - 이어지는 체크들의 상태를 보장하기 위해 레벨을 21로 되돌린다.
  - `app/e2e/effects.mjs`; modify — 20행·29행의 `!x.getData('homing')` → `!x.getData('pet')`
  - `app/e2e/combat.mjs`; modify
    - 84행 `!b.getData('homing')` → `!b.getData('pet')`
    - 111행 `missiles: ...getData('homing')...` → `missiles: ...getData('pet')...`(이름 `missiles`는 체크 출력에만 쓰이므로 유지해도 된다)
  - `grep -rn "getData('homing')" app/e2e`로 남은 곳을 확인한다. 적 탄 검사(`boss-fortress`)는 그대로 둔다.

## Acceptance Criteria
- [ ] Lv17 이상의 펫이 1초마다 가장 가까운 적 방향으로 직선 탄을 쏜다(유도 없음, 레이저 저격형 제외).
- [ ] 펫 진화 Lv22~24에서 오른쪽에 두 번째 펫이 생겨 3 / 4 / 5발을 0.5초 엇갈려 쏜다.
- [ ] 메인 탄·광선·크레센트의 판정이 펫 탄 재사용 후에도 정상이다(effects e2e의 판정 리셋 체크 PASS).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups effects combat boss-fortress` — PASS

## Commit Message
```text
feat(pet): pets fire aimed straight shots; the pet evolution adds a second pet

Plan: 2026-12-04-level-caps-evolution
Phase: P01-level-caps-evolution
Task: T03-pet-aimed-shots

- volleys fan 16° around the nearest damageable enemy (laser snipers excluded); player homing removed
- pet evolution: a right-side pet firing 3/4/5 shots, offset by 0.5s
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
