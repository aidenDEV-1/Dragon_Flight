# Task: T01 스프라이트 준비 스크립트 · 드래곤 기체 · 사다리꼴 판정

## Status: done

## Goal
1. **스프라이트 준비 스크립트:** `design-assets/` 원본 PNG를 게임용으로 정리한다(투명 얼룩 제거, 자르기, 크기 맞춤). 결과는 `app/public/assets/sprites/`에 둔다. 스크립트는 이번 계획의 모든 그림(T02 브레스, T03 용 불꽃 포함)을 한 번에 만든다.
2. **드래곤 기체:** 32px 삼각형 기체를 보라 드래곤 날갯짓 4프레임 애니메이션(높이 56px, 10fps)으로 바꾼다.
3. **사다리꼴 판정:** 판정을 원 12px에서 **머리 폭 8px 사다리꼴**(높이 26px, 아랫변 14px)로 바꾼다.
   - 적 탄·적 몸통·보스·레이저: 사다리꼴로 정확히 판정
   - 지뢰: 기체 중심점
   - 아이템·코인: 사다리꼴을 감싸는 14×26 사각형

## Decision Summary
- **D01(2026-12-07) 사다리꼴 꼭짓점(스프라이트 중심 기준 px):** (−4, −20), (4, −20), (7, 6), (−7, 6)
- **D05(2026-12-05) 파이프라인:** Python 3 + Pillow 스크립트로 처리한다.
  - alpha < 40은 0으로 만든다.
  - 결과 PNG를 커밋한다(빌드에 Python 불필요).
  - 게임 해상도(480×800) 기준 **1배 크기**로 만든다. 다른 텍스처도 모두 1배라 일관되고, 판정 계산이 단순해진다.
- **로딩:** Phaser `BootScene.preload()`에서 `this.load.image(키, 경로)`로 읽는다.
  - 기존 도형 텍스처와 **같은 키**로 읽으면, `create()`의 `if (this.textures.exists(spec.key)) continue;`가 도형 그리기를 자동으로 건너뛴다.

## Implementation

### I01. 스프라이트 준비 스크립트
- Related Files:
  - `app/scripts/prepare-sprites.py`; new
  - `app/public/assets/sprites/*.png`; new (스크립트 결과물, 커밋)
#### Details
- 실행: `python3 -I app/scripts/prepare-sprites.py`(저장소 루트에서). 입력은 `design-assets/`, 출력은 `app/public/assets/sprites/`다(없으면 생성).
- 공통 함수:
  ```python
  from PIL import Image
  ALPHA_MIN = 40
  def clean(im):            # RGBA, near-transparent noise → fully transparent
      im = im.convert('RGBA'); a = im.getchannel('A').point(lambda v: 0 if v < ALPHA_MIN else v); im.putalpha(a); return im
  def trim(im):             # crop to visible pixels
      return im.crop(im.getbbox())
  def fit(im, w, h):        # keep aspect, fit inside w×h, center on a transparent w×h canvas
      s = min(w / im.width, h / im.height); r = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
      c = Image.new('RGBA', (w, h), (0, 0, 0, 0)); c.alpha_composite(r, ((w - r.width) // 2, (h - r.height) // 2)); return c
  def cell(sheet, i, margin=6):   # 4×2 grid on a 1774×887 sheet, gray grid lines removed by the margin
      cw, ch = sheet.width / 4, sheet.height / 2; col, row = i % 4, i // 4
      return sheet.crop((round(col * cw) + margin, round(row * ch) + margin, round((col + 1) * cw) - margin, round((row + 1) * ch) - margin))
  def middle_column(im, columns=5):  # one projectile out of an n-line group
      im = trim(im); w = im.width / columns; return trim(im.crop((round(2 * w), 0, round(3 * w), im.height)))
  ```
- **드래곤 프레임(이 Task에서 사용):**
  - 입력: `dragon-flight-wing-up.png`, `-mid.png`, `-down.png`, `-return.png`(각 543×724)
  - 4장을 `clean`한 뒤 **네 bbox의 합집합**으로 똑같이 자른다(프레임 간 몸 위치 고정).
  - 높이 56에 맞춰 비율대로 리사이즈한다. 너비는 반올림하며 약 44가 된다. 4장 모두 같은 W×56이다.
  - 출력: `player-dragon-0.png`(up), `-1.png`(mid), `-2.png`(down), `-3.png`(return)
- **T02·T03용(같은 스크립트에서 함께 생성):**
  - `dragon-attack-early-evolution-sheet.png` → `clean` 후
    - `breath-early-1.png` = `fit(trim(cell(s,0)), 8, 24)`
    - `breath-early-6.png` = `fit(middle_column(cell(s,5)), 10, 26)`
    - `breath-early-7.png` = `fit(middle_column(cell(s,6)), 12, 28)`
    - `breath-early-8.png` = `fit(middle_column(cell(s,7)), 14, 30)`
  - `dragon-attack-evolution-sheet.png` → `clean` 후
    - `breath-evo-9.png` = `fit(trim(cell(s,0)), 16, 40)`
    - `breath-evo-14.png` = `fit(middle_column(cell(s,5)), 17, 42)`
    - `breath-evo-15.png` = `fit(middle_column(cell(s,6)), 18, 44)`
    - `breath-evo-16.png` = `fit(middle_column(cell(s,7)), 20, 46)`
  - `dragon-breath-projectile.png` → `clean` → `trim` → 높이 320에 맞춘다(너비 비율) → `ult-dragon-flame.png`
- 스크립트 끝에 생성한 파일명과 크기를 출력한다(`print(name, im.size)`).
- **확인:** 결과 PNG의 alpha 히스토그램에서 1~39 구간이 0인지 출력해 확인한다(투명 얼룩 제거).

### I01-2. 원본 제외 (사용자 결정: design-assets는 커밋하지 않음)
- Related Files:
  - `.gitignore`(저장소 루트); modify — 끝에 다음 두 줄을 추가한다. 원본(약 13MB)이 실수로 커밋되지 않게 하기 위해서다. 게임은 `app/public/assets/sprites/`만 쓰고, 배포 빌드도 그것만 복사한다.
    ```
    design-assets/
    dragon-preview.png
    ```
  - 확인: `git status --short`에 `design-assets/`와 `dragon-preview.png`가 더 이상 `??`로 보이지 않는다. `app/public/assets/sprites/`는 새 파일로 보여 커밋된다.

### I02. 로딩 · 애니메이션
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys`; modify — `PlayerF1: 'player-f1'`, `PlayerF2: 'player-f2'`, `PlayerF3: 'player-f3'`, `AnimDragonFly`(애니메이션 키, 별도 객체 `AnimKeys = { DragonFly: 'dragon-fly' } as const`로 export)
  - `app/src/scenes/BootScene.ts` :: `preload`(신규), `create`; modify
#### Details
- ```ts
  preload(): void {
    const base = 'assets/sprites/';
    this.load.image(TextureKeys.Player, `${base}player-dragon-0.png`);
    this.load.image(TextureKeys.PlayerF1, `${base}player-dragon-1.png`);
    this.load.image(TextureKeys.PlayerF2, `${base}player-dragon-2.png`);
    this.load.image(TextureKeys.PlayerF3, `${base}player-dragon-3.png`);
  }
  ```
  - Vite는 `app/public/`을 루트에서 서빙하므로 상대 경로 `assets/sprites/...`가 개발·빌드 모두에서 동작한다(`vite.config.ts`의 `base`가 기본값인지 확인하고, 아니면 그에 맞춘다).
- `create()`의 텍스처 루프 다음, `this.scene.start(...)` 앞에 추가한다.
  ```ts
  if (!this.anims.exists(AnimKeys.DragonFly)) {
    this.anims.create({
      key: AnimKeys.DragonFly,
      frames: [TextureKeys.Player, TextureKeys.PlayerF1, TextureKeys.PlayerF2, TextureKeys.PlayerF3].map((key) => ({ key })),
      frameRate: 10,
      repeat: -1,
    });
  }
  ```
- 기존 `TEXTURES`의 `TextureKeys.Player` 삼각형 항목은 삭제한다. 남겨 둬도 키가 이미 있어 건너뛰지만, 죽은 코드라 지운다.

### I03. 판정 순수 함수
- Related Files:
  - `app/src/logic/playerHitbox.ts`; new (Phaser import 금지)
  - `app/src/logic/geometry.ts` :: `Segment`(read-only, import)
#### Details
- ```ts
  // Pure rules: must not import phaser.
  import type { Segment } from './geometry';

  export interface Vec { x: number; y: number }

  /** Dragon hitbox around the sprite centre: head 8px wide (y −20) → chest 14px wide (y +6). Convex, clockwise. */
  export const DRAGON_HITBOX: readonly Vec[] = [
    { x: -4, y: -20 }, { x: 4, y: -20 }, { x: 7, y: 6 }, { x: -7, y: 6 },
  ];
  /** Bounding box of DRAGON_HITBOX relative to the centre (physics body + pickups). */
  export const DRAGON_HITBOX_BOUNDS = { left: -7, top: -20, width: 14, height: 26 } as const;

  export function hitboxAt(x: number, y: number): Vec[] { return DRAGON_HITBOX.map((p) => ({ x: x + p.x, y: y + p.y })); }

  export function pointInConvex(poly: readonly Vec[], px: number, py: number): boolean;  // same sign of cross products on every edge
  export function distPointToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number;
  /** circle (enemy bullet body) touches the polygon */
  export function polygonHitsCircle(poly: readonly Vec[], cx: number, cy: number, r: number): boolean;
  // = pointInConvex(centre) || any edge distance ≤ r
  /** axis-aligned rect (enemy / boss body) overlaps the convex polygon — SAT on the rect axes and the polygon edge normals */
  export function polygonHitsRect(poly: readonly Vec[], x: number, y: number, w: number, h: number): boolean;
  /** beam: segment with half width touches the polygon */
  export function polygonHitsBeam(poly: readonly Vec[], seg: Segment, halfWidth: number): boolean;
  // = any polygon vertex within halfWidth of seg || seg endpoint inside poly || seg crosses an edge (segment-segment intersection)
  ```
- `Segment`의 필드명(`x1,y1,x2,y2`)은 `geometry.ts`의 정의를 따른다.

### I04. GameScene · Hazard 연결
- Related Files:
  - `app/src/scenes/GameScene.ts` :: 상수 `PLAYER_HITBOX`, `create`(플레이어 생성·overlap), `update`(hazards 호출), `spawnDashGhost`; modify
  - `app/src/entities/hazards.ts` :: `update`; modify
#### Details
- `PLAYER_HITBOX` 상수를 삭제하고 사용처 두 곳을 교체한다.
- 플레이어 생성(현재 `this.physics.add.sprite(GAME_WIDTH / 2, PLAYER_START_Y, TextureKeys.Player)` 다음):
  ```ts
  this.player.play(AnimKeys.DragonFly);
  const pb = this.player.body as Phaser.Physics.Arcade.Body;
  // body = hitbox bounds (pickups, world bounds); exact collisions use the trapezoid in the process callbacks
  pb.setSize(DRAGON_HITBOX_BOUNDS.width, DRAGON_HITBOX_BOUNDS.height, false);
  pb.setOffset(this.player.width / 2 + DRAGON_HITBOX_BOUNDS.left, this.player.height / 2 + DRAGON_HITBOX_BOUNDS.top);
  ```
  - 기존 `.setSize(PLAYER_HITBOX, PLAYER_HITBOX, true)` 줄은 삭제한다.
  - 프레임 4장이 같은 크기라 애니메이션 중에도 오프셋이 그대로다.
- overlap 등록(현재 `this.physics.add.overlap(this.player, this.enemies, this.onPlayerHitEnemy, undefined, this);` 등):
  ```ts
  const hitsRect = (_p: unknown, o: unknown) => { const b = (o as Sprite).body as Phaser.Physics.Arcade.Body; return polygonHitsRect(this.playerHitbox(), b.x, b.y, b.width, b.height); };
  const hitsCircle = (_p: unknown, o: unknown) => { const b = (o as Sprite).body as Phaser.Physics.Arcade.Body; return polygonHitsCircle(this.playerHitbox(), b.center.x, b.center.y, b.halfWidth); };
  this.physics.add.overlap(this.player, this.enemies, this.onPlayerHitEnemy, hitsRect, this);
  this.physics.add.overlap(this.player, this.enemyBullets, this.onPlayerHitBullet, hitsCircle, this);
  ```
  - 모든 적 탄 body는 `setCircle`이다(`fireEnemyBullet`). 그래서 `halfWidth`가 반지름이다.
- `spawnBoss`의 `this.physics.add.overlap(this.player, boss.sprite, () => this.damagePlayer())` → 네 번째 인자로 같은 `hitsRect`(boss.sprite body)를 넘긴다. `hitsRect`는 메서드로 빼서(`private playerHitsRect = (...)`) 두 곳에서 재사용한다.
- 신규 메서드: `private playerHitbox(): Vec[] { return hitboxAt(this.player.x, this.player.y); }`
- `hazards.update` 호출: `this.hazards.update(now, this.player, PLAYER_HITBOX / 2, () => this.damagePlayer());` → `this.hazards.update(now, this.player, (seg, hw) => polygonHitsBeam(this.playerHitbox(), seg, hw), () => this.damagePlayer());`
- `hazards.ts` `update` 시그니처: `update(nowMs: number, player: { x: number; y: number }, beamHitsPlayer: (seg: Segment, halfWidth: number) => boolean, onPlayerHit: () => void): void`
  - 빔 판정 `distancePointToSegment(player.x, player.y, b.seg) <= b.halfWidth + playerRadius` → `beamHitsPlayer(b.seg, b.halfWidth)`
  - 지뢰는 그대로(`isInsideCircle(player.x, player.y, ...)`, 중심점)다.
  - `distancePointToSegment` import가 남는지 확인하고, 안 쓰이면 지운다.
- `spawnDashGhost`: `TextureKeys.Player` → `this.player.texture.key`(현재 프레임 그대로 잔상)
- `shieldRing` 반지름 20은 드래곤 몸통을 감싸므로 그대로 둔다(육안 확인).

### I05. 테스트 · e2e
- Related Files:
  - `app/test/logic/playerHitbox.test.ts`; new
    - `pointInConvex`: 중심(0,0) 안(true), (0,−21) 밖, (−7,6) 경계(true), (6,−20) 밖(윗변 폭 8)
    - `polygonHitsCircle`: 왼쪽 날개 위치(−15, −5) r4는 false. 머리 옆(−6, −19) r4는 true(머리 폭이 넓어 닿음). 꼬리(0, 18) r4는 false.
    - `polygonHitsRect`: 몸통과 겹치는 사각(−2,−2,4,4)은 true, 날개 쪽 사각(−22,−8,8,8)은 false
    - `polygonHitsBeam`: 기체를 가로지르는 수평 빔(y=0, x −100..100, 폭 2)은 true. y=−30 수평 빔은 false. y=−22 빔 halfWidth 3은 true(머리 윗변까지 거리 2).
    - `hitboxAt(10, 20)`의 첫 점이 (6, 0)이다.
  - `app/e2e/dash.mjs`; modify — `bump.sx === 1 && bump.sy === 1` 확인은 그대로 둔다(드래곤 scale 1).
  - `app/e2e/weapon-powerups.mjs` 또는 신규 `app/e2e/dragon.mjs`(run-all에 등록하면 13개가 된다). **기존 스위트에 추가하는 쪽**을 택한다(`effects.mjs` 끝, `await t.finish()` 앞):
    ```js
    // dragon: 4-frame wing animation, 56px tall, trapezoid hitbox (bullets on the wing miss, on the chest hit)
    const dragon = await t.game((s) => ({ key: s.player.texture.key, h: s.player.height, anim: s.player.anims.currentAnim?.key, bw: s.player.body.width, bh: s.player.body.height }));
    await t.sleep(300);
    const frame2 = await t.game((s) => s.player.texture.key);
    const hits = await t.game((s) => {
      s.run.health = { ...s.run.health, hp: 3, invincibleUntilMs: 0, shield: false };
      s.player.setPosition(240, 600);
      const fire = (dx, dy) => s.fireEnemyBullet({ x: 240 + dx, y: 600 + dy, angleRad: Math.PI / 2, speed: 0, size: 'small' });
      fire(-17, -5); // wing
      return 1;
    });
    await t.sleep(150);
    const wing = await t.game((s) => s.run.health.hp);
    await t.game((s) => { s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.fireEnemyBullet({ x: 240, y: 598, angleRad: Math.PI / 2, speed: 0, size: 'small' }); return 1; });
    await t.sleep(150);
    const chest = await t.game((s) => s.run.health.hp);
    await t.page.screenshot({ path: `${OUT}/dragon-player.png` });
    t.check('dragon: animated 56px sprite, 14x26 body; wing graze misses, chest hit counts', dragon.anim === 'dragon-fly' && dragon.h === 56 && dragon.bw === 14 && dragon.bh === 26 && frame2 !== dragon.key && wing === 3 && chest === 2, { dragon, frame2, wing, chest });
    ```
    - `effects.mjs`의 `isolate()`가 무적을 1e12로 켜므로, 이 체크에서는 무적을 0으로 바꾼다(위 코드). 다른 체크 뒤에 두므로 영향이 없다.
  - 기존 e2e의 피격 관련 체크(`sniper` 레이저 1회 피격, `mines`, `boss-*`)는 사다리꼴로 바뀌어도 통과해야 한다. 레이저는 기체 중심을 조준하므로 그대로 맞는다.

## Acceptance Criteria
- [ ] 기체가 보라 드래곤 4프레임 날갯짓(10fps, 높이 56px)으로 보인다(스크린샷 `dragon-player.png`).
- [ ] 날개·꼬리에 스친 적 탄은 맞지 않고, 머리~가슴 사다리꼴에 닿으면 맞는다. 레이저·적 몸통·보스도 같은 사다리꼴로 판정한다.
- [ ] 결과 PNG에 투명 얼룩(alpha 1~39)이 없다.

## Validation
- `python3 -I app/scripts/prepare-sprites.py` — 파일 목록과 크기 출력
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs effects sniper dash boss-gunship` — PASS(무작위 흔들림은 재실행 확인)

## Commit Message
```text
feat(player): fly as the purple dragon with a trapezoid hitbox

Plan: 2026-12-07-dragon-integration
Phase: P01-dragon-integration
Task: T01-dragon-player

- prepare-sprites.py cleans and sizes the design assets into app/public/assets/sprites
- 4-frame wing animation at 56px; head-to-chest trapezoid hitbox for bullets, bodies and beams
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 95168d6
