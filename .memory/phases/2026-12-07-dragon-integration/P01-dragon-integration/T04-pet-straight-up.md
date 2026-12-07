# Task: T04 펫 위로만 평행 사격

## Status: done

## Goal
펫(1번째, 펫 진화의 2번째)이 적을 조준하지 않고 **본체처럼 위로만** 쏘게 한다. 발수 n은 펫 중심 기준 6px 간격 평행선으로 나간다. 사용자가 "유도탄이 아니라 본체처럼 똑같이 위로만"이라고 요청했다.

## Decision Summary
- **D04(2026-12-07):** 간격 6px, 각도 −π/2 고정. 1초 간격, 피해 1.5, 600px/s, 2번째 펫 0.5초 엇갈림은 그대로다.
- 조준 코드(`pickPetTarget`, `petAimAngles`, `GameScene.petTargets`)는 삭제한다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/pet.ts` :: `PET`, `petAimAngles`(삭제), `pickPetTarget`(삭제), `petLineOffsets`(신규); modify
#### Details
- `PET`에서 `spreadDeg`를 삭제하고 `lineSpacing: 6,`을 추가한다.
- ```ts
  /** x offsets of n parallel pet shots, symmetric around the pet (6px apart). */
  export function petLineOffsets(n: number): number[] {
    if (n <= 0) return [];
    return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * PET.lineSpacing);
  }
  ```
- `petAimAngles`, `pickPetTarget`, `Point` 사용처를 정리한다(`petFollow`가 `Point`를 쓰면 유지).

### I02. GameScene
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `firePetVolley`, `petTargets`(삭제); modify
#### Details
- `firePetVolley(pet, n, now)`를 교체한다.
  ```ts
  /** Straight-up parallel shots, like the main weapon. */
  private firePetVolley(pet: Phaser.GameObjects.Image, n: number, _now: number): void {
    const volleyId = ++this.volleyCounter;
    for (const dx of petLineOffsets(n)) {
      const bullet = this.playerBullets.get() as Sprite | null;
      if (!bullet) return;
      bullet.enableBody(true, pet.x + dx, pet.y - 6, true, true);
      bullet.setTexture(TextureKeys.PetShot).setRotation(0);
      (bullet.body as Phaser.Physics.Arcade.Body).setCircle(3, 0, 4);
      const shot: ShotData = { damage: PET.shotDamage, pierce: false, hitIds: null, hitBoss: false, color: COLORS.pet, volleyId };
      bullet.setData('shot', shot);
      bullet.setData('homing', null);
      bullet.setData('pet', true);
      bullet.setVelocity(0, -PET.shotSpeed);
    }
  }
  ```
  - 호출부(`updateOnePet`)는 그대로 둔다.
- `petTargets` 메서드와 import(`pickPetTarget`, `petAimAngles`)를 삭제한다. `angleTo`가 다른 곳에서 쓰이는지 확인하고 import를 정리한다.

### I03. 테스트 · e2e
- Related Files:
  - `app/test/logic/pet.test.ts`; modify
    - `petAimAngles` 블록 → `petLineOffsets`로 교체: `(0)=[]`, `(1)=[0]`, `(3)=[-6,0,6]`, `(5)` 합 0, 양끝 ±12
    - `pickPetTarget` 블록은 삭제한다.
  - `app/e2e/weapon-powerups.mjs`; modify
    - 펫 체크 이름 `'pet at Lv21 fires aimed straight shots, hidden at Lv16'` → `'pet at Lv21 fires straight-up shots, hidden at Lv16'`
    - `// pets aim at the nearest enemy: ...` 블록(왼쪽 방어형을 세우고 `petVx.every((vx) => vx < 0)`를 보는 부분)을 교체한다. 같은 방식으로 왼쪽에 적을 세운 뒤 다음 체크를 둔다.
      ```js
      const petV = await t.game((s) => s.playerBullets.getChildren().filter((b) => b.active && b.getData('pet')).map((b) => ({ vx: Math.round(b.body.velocity.x), vy: Math.round(b.body.velocity.y) })));
      t.check('pet shots fly straight up even with an enemy to the side', petV.length >= 5 && petV.every((v) => v.vx === 0 && v.vy === -600), petV);
      ```
  - `README.md`: 무기 줄의 `펫이 1초마다 가장 가까운 적을 향해 직선 탄 1~5발` → `펫이 1초마다 위로 직선 탄 1~5발`

## Acceptance Criteria
- [ ] 모든 펫 탄이 위로만(속도 x=0) 6px 간격 평행선으로 나간다. 적 위치와 관계없다.
- [ ] 펫 진화의 2번째 펫도 같은 방식이다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups` — PASS

## Commit Message
```text
feat(pet): pets fire straight up in parallel lines like the main weapon

Plan: 2026-12-07-dragon-integration
Phase: P01-dragon-integration
Task: T04-pet-straight-up

- n shots 6px apart, straight up; targeting code removed
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
