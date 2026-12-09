# Task: T01 꼬마 UFO 텍스처·원형 몸통

## Status: done

## Goal
보스를 뺀 적 5종(일반·돌진·방어 4단계·저격·요새 드론)이 시안 D "꼬마 UFO" 모양으로 보이고, 가운데 얼굴 창에 초록 외계인 얼굴이 보인다. 몸통 판정은 원반+얼굴을 덮는 원이다. 회전은 지금처럼 유지한다. 게임 모토("외계인 세상에서 드래곤과 함께 살아남기")에 맞게 적의 외형을 통일하고, T02에서 얼굴 창에 사진을 끼울 수 있는 기준 좌표를 만든다.

## Decision Summary
- 결정 [D01](../../../decisions/2026-12-09-ufo-enemies.md), [D03](../../../decisions/2026-12-09-ufo-enemies.md)(회전 유지). 시안: `design-assets/ufo-concepts/ufo-concepts.png`(D행).
- 텍스처는 지금처럼 BootScene에서 Graphics로 그린다(HD: `density: RENDER_SCALE`). 모든 UFO는 **100×100 설계 공간**에서 그리고 `g.scaleCanvas(size / 100, size / 100)`로 줄인다. 텍스처 키는 바꾸지 않는다(`enemy`, `enemy-charger`, `enemy-defender`, `enemy-defender-s2`, `enemy-defender-s1`, `enemy-defender-broken`, `enemy-sniper`, `enemy-drone`) — e2e가 키 이름을 비교한다.
- 몸통 판정은 사각형(`setBodySize`)에서 원(`setCircle`)으로 바꾸고, 플레이어-적 충돌 콜백을 `playerHitsRect` → `playerHitsCircle`로 바꾼다.

## Implementation

### I01. 순수 모듈 `ufoArt.ts` (크기·색·얼굴 창·몸통 원)

- Related Files:
  - `app/src/logic/ufoArt.ts` :: `UFO_SIZE`, `UFO_FACE`, `UFO_BODY`, `UFO_PALETTE`, `ufoBodyCircle`, `ufoFaceCircle` — 새 파일; new
  - `app/test/logic/ufoArt.test.ts` — 단위 테스트; new

#### Details
- **Signatures & Types** (파일 첫 줄 주석 `// Pure: must not import phaser.`):
  ```ts
  import type { ShipKind } from './enemyStats'; // 'normal' | 'charger' | 'defender' | 'sniper' | 'drone'

  /** UFO art is drawn in a 100x100 design space, then scaled to UFO_SIZE (1x units, square texture). */
  export const UFO_DESIGN = 100;

  /** texture width = height in 1x units (HD textures are this x RENDER_SCALE px) */
  export const UFO_SIZE: Record<ShipKind, number> = { normal: 36, charger: 36, defender: 42, sniper: 36, drone: 26 };

  /** face window (photo slot) in design space: same for every kind */
  export const UFO_FACE = { cx: 50, cy: 42, r: 26 } as const;

  /** hit circle in design space (covers the dome and the disc) */
  export const UFO_BODY: Record<ShipKind, { cx: number; cy: number; r: number }> = {
    normal: { cx: 50, cy: 56, r: 40 },
    charger: { cx: 50, cy: 56, r: 40 },
    defender: { cx: 50, cy: 50, r: 46 },
    sniper: { cx: 50, cy: 56, r: 40 },
    drone: { cx: 50, cy: 56, r: 40 },
  };

  export interface UfoPalette { main: number; dark: number; light: number }
  export const UFO_PALETTE: Record<ShipKind, UfoPalette> = {
    normal: { main: 0xef5350, dark: 0x8e1c1a, light: 0xffcdd2 },
    charger: { main: 0xffa726, dark: 0xa85a00, light: 0xffe0b2 },
    defender: { main: 0x78909c, dark: 0x37474f, light: 0xcfd8dc },
    sniper: { main: 0x26a69a, dark: 0x00594f, light: 0xb2dfdb },
    drone: { main: 0x76ff03, dark: 0x33691e, light: 0xf1f8e9 },
  };

  /** Arcade circle body in texture px for a texture drawn at `density` (setCircle(radius, offsetX, offsetY)). */
  export function ufoBodyCircle(kind: ShipKind, density: number): { radius: number; offsetX: number; offsetY: number } {
    const k = (UFO_SIZE[kind] * density) / UFO_DESIGN;
    const b = UFO_BODY[kind];
    return { radius: b.r * k, offsetX: (b.cx - b.r) * k, offsetY: (b.cy - b.r) * k };
  }

  /** Face window in texture px (T02 clips photos to this circle). */
  export function ufoFaceCircle(kind: ShipKind, density: number): { cx: number; cy: number; r: number } {
    const k = (UFO_SIZE[kind] * density) / UFO_DESIGN;
    return { cx: UFO_FACE.cx * k, cy: UFO_FACE.cy * k, r: UFO_FACE.r * k };
  }
  ```
- **Test cases** (`ufoArt.test.ts`):
  1. `ufoBodyCircle('normal', 2)` → k = 0.72 → `{ radius: 28.8, offsetX: 7.2, offsetY: 11.52 }` (`toBeCloseTo`).
  2. `ufoBodyCircle('defender', 2)` → k = 0.84 → `{ radius: 38.64, offsetX: 3.36, offsetY: 3.36 }`.
  3. 모든 kind에서 몸통 원이 텍스처 안에 들어간다: `offsetX >= 0`, `offsetY >= 0`, `offsetX + 2*radius <= size*density`, `offsetY + 2*radius <= size*density`.
  4. `ufoFaceCircle('drone', 2)` → k = 0.52 → `{ cx: 26, cy: 21.84, r: 13.52 }`.
  5. 얼굴 창이 몸통 원 안에 있다(모든 kind): 중심 거리 + UFO_FACE.r ≤ UFO_BODY.r + 1e-9 … defender는 거리 8 + 26 = 34 ≤ 46, 나머지 14 + 26 = 40 ≤ 40.

### I02. BootScene: UFO 그리기 함수와 텍스처 교체

- Related Files:
  - `app/src/scenes/BootScene.ts` :: `drawUfo`, `ellipsePoints`, `ufoTexture`, `TEXTURES`, `defenderTexture` — modify
  - `app/src/config/constants.ts` :: `COLORS.enemy`, `COLORS.enemyCore`, `COLORS.charger`, `COLORS.defender` — read-only. BootScene에서 더는 안 쓰게 된다. 다른 파일이 쓰는지 `grep -rn "COLORS.enemy\b\|COLORS.enemyCore\|COLORS.charger\|COLORS.defender\b" src`로 확인하고, 아무도 안 쓰면 지운다. `COLORS.defenderCore`(방어형 탄·장전 구슬)와 `COLORS.defenderShield`는 그대로 둔다.

#### Details
- import 추가: `import { UFO_DESIGN, UFO_PALETTE, UFO_SIZE } from '../logic/ufoArt';`, `import type { ShipKind } from '../logic/enemyStats';`
- **헬퍼** (파일 위쪽, `defenderTexture` 자리에):
  ```ts
  /** Rotated ellipse as a polygon (Graphics.fillEllipse cannot rotate). */
  function ellipsePoints(cx: number, cy: number, rx: number, ry: number, rot: number, n = 16): Phaser.Types.Math.Vector2Like[] {
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const x = Math.cos(a) * rx;
      const y = Math.sin(a) * ry;
      return { x: cx + x * Math.cos(rot) - y * Math.sin(rot), y: cy + x * Math.sin(rot) + y * Math.cos(rot) };
    });
  }

  /** Green alien in the face window (design space; window = circle (50, 42) r 26). T02 photos cover it. */
  function drawAlienFace(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(0x1a237e); g.fillCircle(50, 42, 26); // dark glass behind the head
    g.fillStyle(0xa5d66f); g.fillEllipse(50, 40, 34, 34); g.fillTriangle(36, 46, 64, 46, 50, 64); // head + pointed chin
    g.fillStyle(0x111111);
    g.fillPoints(ellipsePoints(41, 44, 7, 4.5, 0.5), true);
    g.fillPoints(ellipsePoints(59, 44, 7, 4.5, -0.5), true);
    g.fillStyle(0xffffff); g.fillCircle(39, 42.5, 1.5); g.fillCircle(57, 42.5, 1.5);
    g.lineStyle(1.5, 0x33691e); g.lineBetween(47, 56, 53, 56);
  }

  /**
   * "Little UFO" (design D) in the 100x100 design space: antenna, big face window on a chunky disc.
   * shieldAlpha: defender bubble opacity (0 = no bubble). "Forward" is down: chargers/snipers/drones rotate by (angle - π/2) as before.
   */
  function drawUfo(g: Phaser.GameObjects.Graphics, kind: ShipKind, shieldAlpha = 0): void {
    const c = UFO_PALETTE[kind];
    if (kind === 'charger') {
      for (const x of [26, 74]) { // thruster flames point up (it dives down)
        g.fillStyle(0xffeb3b); g.fillTriangle(x - 5, 50, x + 5, 50, x, 30);
        g.fillStyle(0xffffff); g.fillTriangle(x - 3, 50, x + 3, 50, x, 40);
      }
    }
    g.lineStyle(3, c.light); g.lineBetween(50, 14, 50, 6);
    g.fillStyle(kind === 'sniper' ? 0xff1744 : c.light); g.fillCircle(50, 6, 4.5);
    g.fillStyle(c.dark); g.fillEllipse(50, 70, 90, 34);
    g.fillStyle(c.main); g.fillEllipse(50, 66, 90, 30);
    g.fillStyle(0xfff59d); for (const x of [16, 33, 67, 84]) g.fillCircle(x, 70, 3.5);
    if (kind === 'charger') {
      g.fillStyle(c.main); g.fillTriangle(8, 64, 2, 86, 22, 74); g.fillTriangle(92, 64, 98, 86, 78, 74);
      g.lineStyle(2, c.dark); g.strokeTriangle(8, 64, 2, 86, 22, 74); g.strokeTriangle(92, 64, 98, 86, 78, 74);
    }
    if (kind === 'defender') {
      g.fillStyle(c.dark); g.fillEllipse(50, 74, 86, 16); // armour band
      g.fillStyle(c.light); for (const x of [20, 35, 50, 65, 80]) g.fillCircle(x, 76, 2);
    }
    if (kind === 'sniper') {
      g.fillStyle(c.light); g.fillRect(45, 78, 10, 18);
      g.fillStyle(0xff1744); g.fillCircle(50, 95, 3.5);
    } else {
      g.fillStyle(c.light, 0.8); g.fillRect(40, 80, 20, 5);
    }
    g.fillStyle(c.dark); g.fillCircle(50, 42, 29); // window frame
    drawAlienFace(g);
    g.lineStyle(2, 0xffffff); g.strokeCircle(50, 42, 26);
    g.lineStyle(2.5, 0xffffff, 0.7); g.beginPath(); g.arc(50, 42, 21, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(260)); g.strokePath();
    if (shieldAlpha > 0) {
      g.fillStyle(0x90caf9, 0.12 * (shieldAlpha / 0.9)); g.fillCircle(50, 50, 48);
      g.lineStyle(2.5, 0x90caf9, shieldAlpha); g.strokeCircle(50, 50, 48);
    }
  }

  function ufoTexture(key: string, kind: ShipKind, shieldAlpha = 0): TextureSpec {
    const size = UFO_SIZE[kind];
    return {
      key, width: size, height: size, density: RENDER_SCALE,
      draw: (g) => {
        g.scaleCanvas(size / UFO_DESIGN, size / UFO_DESIGN); // stacks on create()'s density scale
        drawUfo(g, kind, shieldAlpha);
      },
    };
  }
  ```
- **`TEXTURES` 교체**:
  - `TextureKeys.Enemy` 항목 → `ufoTexture(TextureKeys.Enemy, 'normal')`
  - `TextureKeys.EnemyCharger` → `ufoTexture(TextureKeys.EnemyCharger, 'charger')`
  - `TextureKeys.EnemySniper` → `ufoTexture(TextureKeys.EnemySniper, 'sniper')` (주석 "barrel points down; rotate…" 삭제)
  - `TextureKeys.EnemyDrone` → `ufoTexture(TextureKeys.EnemyDrone, 'drone')` (육각형 그리기 삭제)
  - `defenderTexture(...)` 4줄 → `ufoTexture(TextureKeys.EnemyDefender, 'defender', defenderRingAlpha(3))`, `…EnemyDefenderS2…defenderRingAlpha(2)`, `…EnemyDefenderS1…defenderRingAlpha(1)`, `ufoTexture(TextureKeys.EnemyDefenderBroken, 'defender', 0)`. 4장이 같은 크기(42)라 텍스처를 바꿔도 몸통이 유지된다. 기존 `defenderTexture` 함수는 삭제.
- `EnemyBulletDrone`(드론 탄) 텍스처는 T01에서 건드리지 않는다(T03에서 삭제).

### I03. 원형 몸통과 플레이어 충돌 판정

- Related Files:
  - `app/src/entities/enemies.ts` :: `spawnShip` — modify
  - `app/src/scenes/GameScene.ts` :: `create()`의 `this.physics.add.overlap(this.player, this.enemies, this.onPlayerHitEnemy, this.playerHitsRect, this)` (현재 약 399행) — modify

#### Details
- `spawnShip`에서
  ```ts
  enemy.setBodySize(enemy.width, enemy.height, true);
  ```
  를
  ```ts
  const hb = ufoBodyCircle(kind, RENDER_SCALE); // texture px (the sprite scale applies on top)
  enemy.setCircle(hb.radius, hb.offsetX, hb.offsetY);
  ```
  로 바꾼다. import: `import { ENEMY_SPRITE_SCALE, RENDER_SCALE } from '../logic/artScale';`, `import { ufoBodyCircle } from '../logic/ufoArt';`. 주석 "setBodySize below is in texture px"는 "setCircle below is in texture px"로 고친다.
- 풀 재사용 주의: 모든 적이 매번 `setCircle`을 호출하므로 이전 사각형 몸통이 남지 않는다.
- GameScene 플레이어-적 overlap의 process 콜백을 `this.playerHitsCircle`로 바꾼다(원 몸통은 `body.center`·`body.halfWidth`가 반지름). 보스 overlap(`playerHitsRect`, 약 720행)은 그대로 둔다.

### I04. 회전은 그대로

- 돌진형·저격형·드론의 `setRotation` 코드는 **건드리지 않는다**(결정 D03: 지금처럼 회전 유지). UFO 그림은 "아래가 앞"이므로(저격형 총열이 아래) 기존 회전식 `angle - Math.PI / 2`가 그대로 맞다.

### I05. README

- Related Files: `README.md`(저장소 루트) — modify
- 적 설명 단락 첫머리(일반 적 항목 앞)에 한 줄 추가: "보스를 뺀 적은 모두 꼬마 UFO 모양(가운데 얼굴 창, 기본은 외계인 얼굴)."

## Acceptance Criteria
- [ ] 게임에서 일반·돌진·방어·저격 적과 요새 드론이 꼬마 UFO로 보이고, 얼굴 창에 외계인 얼굴이 보인다.
- [ ] 방어형은 방어막 거품이 막을 때마다 흐려지고, 깨지면 거품이 사라진다(텍스처 키 순서 그대로).
- [ ] 돌진형·저격형·드론은 지금처럼 진행/조준 방향으로 회전한다(총열·앞쪽이 그 방향).
- [ ] 적 몸통이 원(`body.isCircle === true`)이고 반지름이 `ufoBodyCircle` 값 × `ENEMY_SPRITE_SCALE`(월드 px)와 같다.
- [ ] 단위 테스트·빌드·전체 e2e 통과, FPS ≥ 55.

## Validation
- `cd app && npx vitest run test/logic/ufoArt.test.ts` — 5개 통과
- `cd app && npm test && npm run build` — 전부 통과, 타입 오류 없음(미사용 import 금지: `noUnusedLocals`)
- `cd app && node e2e/run-all.mjs` — 전부 통과. 추가로 `app/e2e/enemies.mjs` 마지막 fps 체크 바로 앞에 다음 체크를 넣는다:
  ```js
  // every non-boss enemy is a UFO with a circle body
  const ufo = await t.page.evaluate(async () => {
    const s = window.__SKY_GAME__.scene.getScene('Game');
    const mod = await import('/src/entities/enemies.ts');
    const out = {};
    for (const kind of ['normal', 'charger', 'defender', 'sniper']) {
      const e = mod.spawnShip(s.world, kind, { x: 300, y: 300 });
      out[kind] = { key: e.texture.key, w: e.width, circle: e.body.isCircle, r: Math.round(e.body.halfWidth * 10) / 10, rot: e.rotation };
      e.disableBody(true, true);
    }
    return out;
  });
  t.check('non-boss enemies: UFO textures with circle bodies',
    ufo.normal.w === 72 && ufo.defender.w === 84 && Object.values(ufo).every((u) => u.circle)
    && Math.abs(ufo.normal.r - 28.8 * 0.65) < 0.2 && Math.abs(ufo.defender.r - 38.64 * 0.65) < 0.2, ufo);
  ```
  (`e.width`는 텍스처 px: 36×2=72, 42×2=84. `body.halfWidth`는 월드 px = 텍스처 px × 0.65.)
- 스크린샷 육안 확인: `app/e2e/out/boss-fortress-drones.png`, enemies 스위트 스크린샷에서 UFO·외계인 얼굴이 보이는지.

## Commit Message
```text
feat(enemies): little UFO art with an alien face window, circle bodies

Plan: 2026-12-09-ufo-enemies
Phase: P01-ufo-enemies
Task: T01-ufo-textures

- Normal, charger, defender (4 shield stages), sniper and drone redrawn as the
  "little UFO" (design D) in a 100x100 design space; green alien face by default
- ufoArt.ts: sizes, palette, face window and hit circle per kind
- Enemy bodies are circles; player-enemy contact uses the circle check
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
