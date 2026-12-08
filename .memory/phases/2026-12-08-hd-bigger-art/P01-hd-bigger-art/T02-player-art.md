# Task: T02 플레이어 쪽 ×1.4 (드래곤·펫·불꽃·탄)

## Status: done

## Goal
드래곤, 펫, 궁극기 불꽃, 플레이어 탄 전부(캡슐·잎·보라·광선·펫 탄), 보라 발사 섬광을 1.4배 크게 보이게 한다. 텍스처는 2배 픽셀(밀도 2)로 만들어 T01의 2배 캔버스에서 선명하게 그린다. 판정, 탄 간격, 발사 위치, 펫 위치도 ×1.4로 늘린다.

## Decision Summary
- [결정 D03·D04](../../../decisions/2026-12-08-hd-bigger-art.md).
- **규칙:**
  - 범위 안의 텍스처는 옛 크기 × `RENDER_SCALE`(2) 픽셀로 만든다.
  - 그 텍스처를 쓰는 오브젝트는 `setScale(PLAYER_SPRITE_SCALE)`(= 1.4 / 2 = 0.7)로 표시한다.
  - Arcade 바디 크기·오프셋은 텍스처 픽셀 단위다. 그래서 옛 수치 × 2로 쓰면 월드 크기가 옛 수치 × 1.4가 된다.
  - 월드 좌표로 쓰는 값(발사 위치, 탄 간격, 펫 위치, 드래곤 다각형)은 옛 값 × 1.4다.
- `weapon.ts`의 오프셋 상수와 그 테스트는 바꾸지 않는다. 발사할 때 `× PLAYER_ART_SCALE`을 곱한다.

## Implementation

### I01. 배율 상수
- Related Files:
  - `app/src/logic/artScale.ts`; modify

#### Details
- 추가한다.
  ```ts
  /** dragon, pet, ultimate flame, every player shot: drawn this much bigger than the original 1x art (hitboxes too) */
  export const PLAYER_ART_SCALE = 1.4;
  /** sprite scale for an HD (density RENDER_SCALE) player texture */
  export const PLAYER_SPRITE_SCALE = PLAYER_ART_SCALE / RENDER_SCALE;
  ```

### I02. PNG 스프라이트 밀도 2
- Related Files:
  - `app/scripts/prepare-sprites.py` :: `main`, new `DENSITY`; modify
  - `app/public/assets/sprites/*.png` — 다시 생성(전부 바뀜, 의도한 변경); modify

#### Details
- `DRAGON_BOOST` 아래에 상수를 추가한다.
  ```python
  # textures are drawn at 2x pixels: the game renders the 576x768 world on a 2x canvas (app/src/logic/artScale.ts RENDER_SCALE)
  DENSITY = 2
  ```
- `main()`에서 모든 목표 크기에 `DENSITY`를 곱한다.
  - 드래곤: `h = 56` → `h = 56 * DENSITY`
  - `breath-early-1`: `fit(..., 8, 24)` → `fit(..., 8 * DENSITY, 24 * DENSITY)`
  - early-6/7/8: (10,26) (12,28) (14,30)
  - evo-9/14/15/16: (16,40) (17,42) (18,44) (20,46)
  - leaf: (16,30)
  - 위 6/7/8, 9/14/15/16, leaf도 모두 같은 식으로 바꾼다.
  - 불꽃: `fh = 320` → `fh = 320 * DENSITY`
- 루트에서 `python3 -I app/scripts/prepare-sprites.py`를 실행한다. 로그의 크기가 정확히 옛 크기 × 2인지 본다(드래곤 높이 112, early-1 16×48, evo-9 32×80, leaf 32×60, 불꽃 높이 640).
- `design-assets/`는 커밋하지 않는다.

### I03. 생성 텍스처 밀도 지원 + 플레이어 쪽 생성 텍스처
- Related Files:
  - `app/src/scenes/BootScene.ts` :: `TextureSpec`, `beamTexture`, `TEXTURES`의 Pet·PetShot·MuzzleFlash, `create`; modify

#### Details
- `TextureSpec`에 선택 필드를 추가한다.
  ```ts
  /** drawn at this pixel density (width/height stay in 1x units; the texture is width*density x height*density) */
  density?: number;
  ```
- `create()`의 생성 루프를 바꾼다.
  ```ts
  for (const spec of TEXTURES) {
    if (this.textures.exists(spec.key)) continue;
    const d = spec.density ?? 1;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    if (d !== 1) g.scaleCanvas(d, d); // every draw command (and line width) is scaled into the bigger texture
    spec.draw(g);
    g.generateTexture(spec.key, spec.width * d, spec.height * d);
    g.destroy();
  }
  ```
  - **확인 필수:** `generateTexture`는 캔버스 렌더러로 그리고, `scaleCanvas` 명령을 적용한다.
    - 실행 후 dev 콘솔(e2e `t.game`)에서 `s.textures.get('pet').getSourceImage().width`가 28인지 본다.
    - 스크린샷에서 펫이 잘리지 않고 1.4배로 보이는지 본다.
    - 만약 잘리거나 1배로 그려지면 `scaleCanvas`가 무시된 것이다. 이때는 해당 스펙의 `draw` 안 좌표·크기·선 두께에 직접 `d`를 곱하는 방식으로 바꾸고 보고한다.
- 다음 스펙에 `density: RENDER_SCALE`를 추가한다(import `RENDER_SCALE` from `../logic/artScale`).
  - `beamTexture`가 반환하는 객체(Beam8/11/14)
  - `TextureKeys.Pet`
  - `TextureKeys.PetShot`
  - `TextureKeys.MuzzleFlash`
- 그 밖의 스펙은 이 Task에서 건드리지 않는다(T03 범위이거나 범위 밖).

### I04. 드래곤 판정 ×1.4
- Related Files:
  - `app/src/logic/playerHitbox.ts` :: `DRAGON_HITBOX`, `DRAGON_HITBOX_BOUNDS`, `hitboxAt`, new `PLAYER_HITBOX`; modify
  - `app/test/logic/playerHitbox.test.ts`; modify

#### Details
- `DRAGON_HITBOX`(옛 1배 다각형)는 그대로 두고 주석을 `/** Dragon hitbox at 1x art ... */`로 바꾼다. 아래를 추가·변경한다.
  ```ts
  import { PLAYER_ART_SCALE } from './artScale';

  /** DRAGON_HITBOX scaled with the dragon sprite (PLAYER_ART_SCALE): what collisions use. */
  export const PLAYER_HITBOX: readonly Vec[] = DRAGON_HITBOX.map((p) => ({ x: p.x * PLAYER_ART_SCALE, y: p.y * PLAYER_ART_SCALE }));

  /** Bounding box of PLAYER_HITBOX relative to the centre (physics body + pickups). */
  export const DRAGON_HITBOX_BOUNDS = {
    left: -7 * PLAYER_ART_SCALE,
    top: -20 * PLAYER_ART_SCALE,
    width: 14 * PLAYER_ART_SCALE,
    height: 26 * PLAYER_ART_SCALE,
  } as const;

  export function hitboxAt(x: number, y: number): Vec[] {
    return PLAYER_HITBOX.map((p) => ({ x: x + p.x, y: y + p.y }));
  }
  ```
- 테스트:
  - `const P = DRAGON_HITBOX;` 기반 테스트는 1배 다각형 모양 검사라 그대로 둔다.
  - `'moves with the sprite'`를 바꾼다.
    ```ts
    const p0 = hitboxAt(10, 20)[0];
    expect(p0.x).toBeCloseTo(10 - 4 * 1.4);
    expect(p0.y).toBeCloseTo(20 - 20 * 1.4);
    ```
  - 추가한다: `expect(PLAYER_HITBOX[2].x).toBeCloseTo(7 * 1.4);` (import에 `PLAYER_HITBOX`).

### I05. 펫 위치 ×1.4
- Related Files:
  - `app/src/logic/pet.ts` :: `PET`; modify
  - `app/test/logic/pet.test.ts`; modify

#### Details
- 펫 위치를 바꾼다(주석에 "×1.4 with the bigger dragon").
  - `offsetX: -24` → `-34`
  - `offsetY: 10` → `14`
  - `pet2OffsetX: 24` → `34`
- `lineSpacing: 6`은 그대로 둔다. 발사할 때 ×1.4를 곱한다(I06).
- `pet.test.ts` 13행 `toBe(200 + 24)` → `toBe(200 + 34)`. 나머지는 `PET.*`를 참조하므로 그대로 통과한다.

### I06. GameScene 적용
- Related Files:
  - `app/src/scenes/GameScene.ts`; modify

#### Details
- import: `import { PLAYER_ART_SCALE, PLAYER_SPRITE_SCALE, RENDER_SCALE } from '../logic/artScale';`
- **`BULLET_BODIES`:** 모든 값을 ×2(텍스처 픽셀)로 바꾸고 주석을 `/** hitbox in texture px (HD textures: 2x the old 1x numbers; x sprite scale 0.7 = old x1.4 in the world) */`로 바꾼다.

  | look | w | h |
  | --- | --- | --- |
  | bolt4 | 8 | 28 |
  | bolt5 | 10 | 28 |
  | bolt6 | 12 | 28 |
  | bolt7 | 14 | 28 |
  | leaf | 24 | 32 |
  | crescent 6종 | 28 | 22 |
- **드래곤(create):**
  - `this.player.setCollideWorldBounds(true).setDepth(10)` 뒤에 `.setScale(PLAYER_SPRITE_SCALE)`를 잇는다.
  - 바디를 바꾼다. Arcade 바디는 텍스처 단위라 월드 값을 scale로 나눈다.
    ```ts
    const s = PLAYER_SPRITE_SCALE;
    pb.setSize(DRAGON_HITBOX_BOUNDS.width / s, DRAGON_HITBOX_BOUNDS.height / s, false);
    pb.setOffset(this.player.width / 2 + DRAGON_HITBOX_BOUNDS.left / s, this.player.height / 2 + DRAGON_HITBOX_BOUNDS.top / s);
    ```
    - 결과: 월드 바디 19.6×36.4, 기체 중심 기준 위로 28px.
- **펫:** `this.pet`·`this.pet2` 생성 체인에 `.setScale(PLAYER_SPRITE_SCALE)`를 추가한다.
- **대시 잔상(`spawnDashGhost`):** `this.add.image(...)` 체인에 `.setScale(PLAYER_SPRITE_SCALE)`를 추가한다.
- **`fireWeapon`:**
  - `bullet.enableBody(true, this.player.x + shot.offsetX, this.player.y - 18, true, true);` → `bullet.enableBody(true, this.player.x + shot.offsetX * PLAYER_ART_SCALE, this.player.y - 18 * PLAYER_ART_SCALE, true, true);`
  - `bullet.setTexture(shotTexture).setRotation(0);` → `bullet.setTexture(shotTexture).setRotation(0).setScale(PLAYER_SPRITE_SCALE);`
  - 바디 오프셋 `body.setOffset((bullet.width - hb.w) / 2, 2);` → `body.setOffset((bullet.width - hb.w) / 2, 2 * RENDER_SCALE);`
  - 광선의 `bullet.setBodySize(bullet.width, bullet.height, true)`는 그대로 둔다(텍스처 전체 × scale).
  - **섬광:** `this.muzzleFlash.scaleX = muzzleFlashWidthPx(...) / MUZZLE_FLASH.textureWidth;` → `this.muzzleFlash.scaleX = (muzzleFlashWidthPx(spec.shots.length, CRESCENT_SPACING_PX) * PLAYER_ART_SCALE) / (MUZZLE_FLASH.textureWidth * RENDER_SCALE);`
- **섬광 그리기(`.setPosition(this.player.x, this.player.y + MUZZLE_FLASH.offsetY)`이 있는 함수):**
  - 위치를 `this.player.y + MUZZLE_FLASH.offsetY * PLAYER_ART_SCALE`로 바꾼다.
  - `this.muzzleFlash.scaleY = f.scaleY;` → `this.muzzleFlash.scaleY = f.scaleY * PLAYER_SPRITE_SCALE;`
  - `effects.ts`의 `MUZZLE_FLASH` 상수와 테스트는 그대로 둔다.
- **`firePetVolley`:**
  - `bullet.enableBody(true, pet.x + dx, pet.y - 6, true, true);` → `bullet.enableBody(true, pet.x + dx * PLAYER_ART_SCALE, pet.y - 6 * PLAYER_ART_SCALE, true, true);`
  - `bullet.setTexture(TextureKeys.PetShot).setRotation(0);` → `... .setRotation(0).setScale(PLAYER_SPRITE_SCALE);`
  - `setCircle(3, 0, 4)` → `setCircle(6, 0, 8)` (텍스처 12×28 기준, 월드 반지름 4.2).
- **궁극기 불꽃:** `.setScale(flame.scale)` → `.setScale(flame.scale * PLAYER_SPRITE_SCALE)`. 텍스처가 높이 640(밀도 2)이므로 결과 크기는 옛 크기 × 1.4다.
- **진화 카드 아이콘:** `this.add.image(x, 340, icon).setScale(card.id === 'pet' ? 2 : 1.5)`를 바꾼다.
  - 펫·광선 텍스처는 이제 밀도 2다. 궁극기 아이콘(PowerupUlt)은 T03 전까지 1배다.
  ```ts
  const iconDensity = card.id === 'ult' ? 1 : RENDER_SCALE; // PowerupUlt becomes HD in T03
  ... this.add.image(x, 340, icon).setScale((card.id === 'pet' ? 2 : 1.5) / iconDensity)
  ```
- **풀링 주의:** 플레이어 탄 풀은 펫 탄과 본 탄이 같이 쓴다. 두 경로 모두 매번 `setScale`을 부르므로 다른 크기가 남지 않는다.

### I07. e2e 기대값
- Related Files:
  - `app/e2e/effects.mjs`, `app/e2e/weapon-powerups.mjs`, `app/e2e/dash.mjs`; modify

#### Details
- `effects.mjs`:
  - 보라 텍스처 표(16행): `[9, 'bullet-crescent', 32, 80], [10, 'bullet-crescent-amber', 32, 80], [12, 'bullet-crescent-orange', 32, 80], [14, 'bullet-crescent-ember', 34, 84], [15, 'bullet-crescent-blaze', 36, 88], [16, 'bullet-crescent-inferno', 40, 92], [21, 'bullet-crescent-inferno', 40, 92]`.
  - 보라 check(22행)를 바꾼다.
    - 이름: ``\`Lv${lv} crescent texture + 19.6x15.4 hitbox\``` (14×11 × 1.4)
    - 조건: `st.key === key && st.w === tw && st.h === th && Math.abs(st.bw - 19.6) < 0.01 && Math.abs(st.bh - 15.4) < 0.01 && st.ox === (tw - 28) / 2 && st.oy === 4`
  - 캡슐 check(30행): `Math.abs(bolt.bw - 5.6) < 0.01 && Math.abs(bolt.bh - 19.6) < 0.01 && bolt.ox === 4 && bolt.oy === 4`.
    - Lv5는 bolt4이고 텍스처 폭 16이라 `(16 - 8) / 2 = 4`.
  - 섬광 check(40·43행): 폭 `54` → `76`, `86` → `120`.
    - `Math.round(displayWidth)` 기준이다: 54×1.4 = 75.6, 86×1.4 = 120.4.
    - 이름의 `(54px)`·`(86px)`도 바꾼다.
  - 드래곤 check(113행):
    - 이름: `'dragon: animated 112px HD sprite (x0.7), 19.6x36.4 body; wing graze misses, chest hit counts'`
    - 조건의 `dragon.h === 56 && dragon.bw === 14 && dragon.bh === 26` → `dragon.h === 112 && Math.abs(dragon.bw - 19.6) < 0.01 && Math.abs(dragon.bh - 36.4) < 0.01`
    - 날개(240−17, 600−5)는 판정이 커져도 빗나간다. y −5에서 반폭 약 8.3, 탄 반지름 4 → 가장 가까운 점 −13.
- `weapon-powerups.mjs`:
  - 30행 `Math.abs(pet.dx + 24) < 8` → `Math.abs(pet.dx + 34) < 8`
  - 51행 `Math.abs(pet2.dx - 24) < 8` → `Math.abs(pet2.dx - 34) < 8`
  - Lv14 폭 check: `st.spread >= 60 && st.spread <= 68` → `st.spread >= 86 && st.spread <= 94`. 64 × 1.4 = 89.6이다. 이름도 `±45px`로 바꾼다.
- `dash.mjs` 61행: `bump.sx === 1 && bump.sy === 1` → `Math.abs(bump.sx - 0.7) < 1e-6 && Math.abs(bump.sy - 0.7) < 1e-6`. 이름 "ship size unchanged"는 그대로 둔다.
- 그 밖에 크기·간격 기대값 때문에 실패하는 check가 있으면 위 규칙(텍스처 ×2, 월드 ×1.4)으로 새 값을 계산해 고치고, 커밋 메시지 아래 Progress에 목록을 남긴다. 규칙으로 설명되지 않는 실패는 고치지 말고 보고한다.

### I08. README
- Related Files:
  - `README.md` :: `## 게임 규칙`의 `**화면**` 항목; modify

#### Details
- `- **화면**: 3:4 세로형(게임 좌표 576×768), ...` 문장 끝에 `. 2배 해상도(1152×1536)로 그려 선명하게 표시하고, 드래곤·펫·플레이어 탄은 1.4배 크기(판정 포함)`를 덧붙인다.

## Acceptance Criteria
- [ ] 드래곤·펫·불꽃·플레이어 탄·보라 섬광이 1.4배로, 선명하게(2배 픽셀) 보인다.
- [ ] 판정이 그림과 같이 1.4배다: 드래곤 바디 19.6×36.4와 다각형, 탄 바디.
- [ ] 탄 줄 간격과 펫 위치가 그림에 맞게 넓어져 탄끼리·펫과 드래곤이 겹쳐 뭉개지지 않는다.
- [ ] 적·아이템·코인 크기는 아직 바뀌지 않는다(T03).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs effects weapon-powerups dash ultimate combat` — PASS
- 스크린샷 육안 확인: `weapon-powerups-lv4/6/14/21.png`, `dragon-player.png`, `evolution-cards.png`.
  - 탄 모양이 시안처럼 보이는지, 펫과 드래곤이 겹치지 않는지, 카드 아이콘 크기가 전과 같은지 본다.

## Commit Message
```text
feat(display): HD player art drawn 1.4x bigger, hitboxes included

Plan: 2026-12-08-hd-bigger-art
Phase: P01-hd-bigger-art
Task: T02-player-art

- dragon, breath, leaf and flame PNGs at 2x pixels; pet, pet shot, beams, muzzle flash generated at density 2
- player sprites at scale 0.7 (=1.4x): bodies, dragon polygon, shot spread, muzzle and pet offsets x1.4
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
- e2e 추가 갱신: effects 'Lv9 muzzle flash'의 dy -20 → -28(섬광 위치 ×1.4, 의도한 변경).
