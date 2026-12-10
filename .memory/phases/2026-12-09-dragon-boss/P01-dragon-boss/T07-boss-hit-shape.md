# Task: T07 보스 피격 모양(가슴 역삼각형 + 머리 원)

## Status: pending

## Goal
드래곤 보스는 탄 중심이 "가슴 역삼각형 ∪ 머리 원" 안에 들어왔을 때만 맞는다. 날개 끝·발톱에 닿은 탄은 그대로 통과한다. 기체가 보스에 부딪혀 다치는 판정도 같은 모양을 쓴다. 도형 보스(그림 파일 없음)는 지금처럼 상자 판정이다. T08(피분수)은 "맞았을 때"만 피를 뿜으므로 이 판정이 먼저 있어야 한다.

## Decision Summary
- 결정 [D08](../../../decisions/2026-12-09-dragon-boss.md). 선행: T02(`Boss.dragon`, `bossArtScale`, `BOSS_ART`, 몸통 상자 (105,105)–(375,405)).
- 모양은 텍스처 px(480×448)로 정의한다:
  - 역삼각형 (110,110)–(370,110)–(240,300)
  - 원 중심 (240,322), 반지름 80
- 월드 좌표 변환: `월드 = 스프라이트 중심 + (텍스처 − (240, 224)) × 배율`. 배율은 포격함 0.5, 요새 0.41667. 보스는 회전하지 않는다.
- Arcade 몸통 상자는 넓은 범위 검사(broad phase)용으로 둔다. 실제로 맞았는지는 overlap의 **processCallback**에서 모양으로 다시 확인한다. processCallback이 false면 Arcade가 충돌 콜백을 부르지 않으므로 탄이 그대로 지나간다.

## Implementation

### I01. 모양과 판정 함수(순수)

- Related Files:
  - `app/src/logic/bossArt.ts` :: `BOSS_ART.hitTriangle`, `BOSS_ART.hitCircle`, `bossHitShape`, `pointInBossShape` — modify(T02에서 만든 파일)
  - `app/src/logic/playerHitbox.ts` :: `polygonsOverlap` — new export(같은 파일의 private `project`를 재사용); modify
  - `app/test/logic/bossArt.test.ts` — modify
  - `app/test/logic/playerHitbox.test.ts` — modify(없으면 new)

#### Details
- `BOSS_ART`에 추가:
  ```ts
  /** hit shape in texture px: chest triangle (wide top, apex down) and the head circle (face + dragon head) */
  hitTriangle: [{ x: 110, y: 110 }, { x: 370, y: 110 }, { x: 240, y: 300 }],
  hitCircle: { x: 240, y: 322, r: 80 },
  ```
  (`as const` 객체 안이므로 타입은 readonly 튜플. 함수에서 `readonly Vec[]`로 받는다.)
- 함수:
  ```ts
  import { pointInConvex, type Vec } from './playerHitbox';

  export interface BossHitShape {
    triangle: Vec[];
    circle: { x: number; y: number; r: number };
  }

  /** the dragon's hit shape in world px for a boss sprite centred at (cx, cy) */
  export function bossHitShape(kind: BossKind, cx: number, cy: number): BossHitShape {
    const k = bossArtScale(kind);
    const ox = cx - (BOSS_ART.textureWidth / 2) * k;
    const oy = cy - (BOSS_ART.textureHeight / 2) * k;
    const c = BOSS_ART.hitCircle;
    return {
      triangle: BOSS_ART.hitTriangle.map((p) => ({ x: ox + p.x * k, y: oy + p.y * k })),
      circle: { x: ox + c.x * k, y: oy + c.y * k, r: c.r * k },
    };
  }

  export function pointInBossShape(shape: BossHitShape, px: number, py: number): boolean {
    const c = shape.circle;
    return Math.hypot(px - c.x, py - c.y) <= c.r || pointInConvex(shape.triangle, px, py);
  }
  ```
  - `pointInConvex`가 시계/반시계 어느 순서든 되는지 `playerHitbox.ts`에서 확인한다(부호 일치 방식이라 둘 다 됨). 위 삼각형 순서는 화면 좌표에서 시계 방향.
- `playerHitbox.ts`에 추가(`polygonHitsRect` 아래):
  ```ts
  /** Two convex polygons overlap (separating axis test on both polygons' edge normals). */
  export function polygonsOverlap(a: readonly Vec[], b: readonly Vec[]): boolean {
    for (const poly of [a, b]) {
      for (let i = 0; i < poly.length; i += 1) {
        const p = poly[i];
        const q = poly[(i + 1) % poly.length];
        const ax = -(q.y - p.y);
        const ay = q.x - p.x;
        const [a0, a1] = project(a, ax, ay);
        const [b0, b1] = project(b, ax, ay);
        if (a1 < b0 || b1 < a0) return false;
      }
    }
    return true;
  }
  ```
- 테스트:
  - `bossArt.test.ts`:
    1. `bossHitShape('A', 360, 120)`: 원 중심 (360, 169), r 40. 삼각형 꼭짓점 (295, 63), (425, 63), (360, 158). 계산: ox = 360−120 = 240, oy = 120−112 = 8.
    2. `pointInBossShape`: 원 중심 true, 삼각형 윗변 가운데 (360, 64) true, 왼쪽 날개 끝 (250, 100) false, 발톱 자리 (260, 200) false(원 밖·삼각형 밖), 원 아래 끝 바로 밖 (360, 210) false.
    3. 요새 `bossHitShape('B', 360, 120)`: r = 80 × 0.41667 ≈ 33.33.
  - `playerHitbox.test.ts`: `polygonsOverlap`
    - 겹치는 두 사각형 → true
    - 떨어진 두 사각형 → false
    - 삼각형 빗변 바깥에서 축에 맞춘 상자(bounding box는 겹치지만 실제로는 안 겹침) → false. 예: 삼각형 (0,0),(10,0),(0,10)과 사각형 (8,8)–(12,12).

### I02. GameScene 적용

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `spawnBoss`(bossColliders), `bulletHitsBoss`(new), `playerHitsBoss`(new) — modify
  - `app/src/entities/boss.ts` :: `Boss.hitShape` — modify

#### Details
- `Boss`에 메서드 추가:
  ```ts
  /** dragon: the chest triangle + head circle in world px; null for the drawn boss (its body box is the shape) */
  hitShape(): BossHitShape | null {
    return this.dragon ? bossHitShape(this.kind, this.sprite.x, this.sprite.y) : null;
  }
  ```
  import `bossHitShape, type BossHitShape`를 `../logic/bossArt`에서.
- GameScene 필드 화살표 함수(기존 `playerHitsRect` 옆):
  ```ts
  /** boss overlaps: the arcade body is only the box around the dragon's hit shape */
  private bulletHitsBoss = (_b: unknown, bullet: unknown): boolean => {
    const shape = this.boss?.hitShape();
    if (!shape) return true; // drawn boss: the body box
    const s = bullet as Sprite;
    return pointInBossShape(shape, s.x, s.y);
  };

  private playerHitsBoss = (_p: unknown, o: unknown): boolean => {
    const shape = this.boss?.hitShape();
    if (!shape) return this.playerHitsRect(_p, o);
    const poly = this.playerHitbox();
    return polygonHitsCircle(poly, shape.circle.x, shape.circle.y, shape.circle.r) || polygonsOverlap(poly, shape.triangle);
  };
  ```
- `spawnBoss`의 `bossColliders`:
  ```ts
  this.physics.add.overlap(boss.sprite, this.playerBullets, (_b, bullet) => this.onBulletHitBoss(bullet as Sprite), this.bulletHitsBoss),
  this.physics.add.overlap(this.player, boss.sprite, () => this.damagePlayer(), this.playerHitsBoss),
  ```
  - 주석 유지: "sprite first, group second: Phaser passes callback args in this order". processCallback도 같은 순서로 `(boss, bullet)`을 받는다.
- import: `pointInBossShape`(`../logic/bossArt`), `polygonsOverlap`(기존 `../logic/playerHitbox` import 줄에 추가). `polygonHitsCircle`은 이미 import돼 있다.
- 관통 탄(`shot.pierce`)은 모양 안에 들어온 프레임에서만 `hitBoss`가 표시되므로, 날개 끝을 지나 몸으로 들어오는 관통 탄도 한 번 맞는다(코드 변경 없음).

### I03. e2e

- Related Files:
  - `app/e2e/boss-gunship.mjs` — modify(T02의 art 체크 다음)

#### Details
```js
// dragon hit shape: a bullet on the wing tip passes, one on the face hits (drawn boss: skipped)
if (art.key === 'boss-dragon') {
  const shape = await t.game((s) => {
    s.boss.sprite.setVelocity(0, 0);
    const b = s.boss.sprite;
    const sh = s.boss.hitShape();
    const fake = (x, y) => ({ x, y });
    return { wing: s.bulletHitsBoss(b, fake(b.x - 110, b.y - 60)), face: s.bulletHitsBoss(b, fake(sh.circle.x, sh.circle.y)), claw: s.bulletHitsBoss(b, fake(b.x - 100, b.y + 80)), r: sh.circle.r };
  });
  t.check('dragon hit shape: wing tip and claws pass, the face hits', !shape.wing && !shape.claw && shape.face && shape.r === 40, shape);
}
```
- 이 체크는 보스가 막 나온 직후(8행 근처)에 둔다. 다음 단계가 순찰 속도를 다시 주므로 `setVelocity(0, 0)`은 남아도 된다(`updateBossA`가 매 프레임 속도를 다시 정함).

## Acceptance Criteria
- [ ] 드래곤 보스: 날개 끝·발톱 자리에 겹친 탄은 사라지지 않고 지나가며 피해도 없다. 가슴·얼굴·머리에 맞은 탄만 피해를 준다.
- [ ] 기체가 날개 끝에 닿아도 다치지 않고, 가슴 삼각형·머리 원에 닿으면 다친다.
- [ ] 도형 보스는 지금과 같다(상자 판정).
- [ ] 궁극기 보스 피해(직접 `damageBoss`)는 영향 없음.

## Validation
- `cd app && npx vitest run test/logic/bossArt.test.ts test/logic/playerHitbox.test.ts` — 통과
- `cd app && npm test && npm run build` — 통과
- `cd app && node e2e/run-all.mjs` — 전부 통과(보스 처치까지 가는 boss-gunship·boss-cycle·finale·combat이 계속 통과해야 함 — 판정이 좁아져 시간 안에 못 잡으면 그 스위트의 대기 시간이 아니라 플레이어 위치를 `s.boss.sprite.x`로 맞추는 기존 방식이 얼굴 아래를 쏘는지 확인)
- 육안: 디버그용으로 `design-assets/boss-hitbox-t07.png`를 만든다. e2e 임시 스크립트로 보스가 나온 화면을 찍고, `s.boss.hitShape()`를 Graphics로 덧그린 장면을 캡처한 뒤 `open`.

## Commit Message
```text
feat(boss): the dragon is hit only on its chest triangle and head circle

Plan: 2026-12-09-dragon-boss
Phase: P01-dragon-boss
Task: T07-boss-hit-shape

- bossArt: hit triangle (110,110)-(370,110)-(240,300) and head circle r80 in texture px
- Player bullets and ship contact use the shape through overlap process callbacks;
  wing tips and claws let shots through. The drawn boss keeps its box
- playerHitbox.polygonsOverlap (SAT for two convex polygons)
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
