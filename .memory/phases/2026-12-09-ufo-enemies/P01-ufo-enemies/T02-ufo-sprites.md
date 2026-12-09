# Task: T02 참고 그림 기반 UFO 스프라이트

## Status: done

## Goal
사용자가 준 참고 일러스트 2장을 잘라 적 스프라이트로 쓴다. 게임 속 적 7종이 미리보기 `design-assets/ufo-ref/ufo-ref-preview-2.png`처럼 보이게 하고, T01의 Graphics 그림을 대체한다. 사용자 요청: "이 정도로 고도화", "드론형이랑 방어형도 고도화한 거 줄게, 잘라다 써".
- 그림 1 `design-assets/ufo-ref/ufo-reference.png`: 일반·돌진형·저격형
- 그림 2 `design-assets/ufo-ref/ufo-reference-2.png`: 요새 드론·방어형(방어막)·방어형(깨짐)

방어형 방어막 단계 4장의 구성:
- 3단계: 방어막 그림 그대로
- 2단계·1단계: "깨짐" 그림 위에 방어막 그림을 반투명하게 겹친다. 맞을수록 흐려진다.
- 깨짐: "깨짐" 그림

## Decision Summary
- 결정 [D06](../../../decisions/2026-12-09-ufo-enemies.md)(수정됨). 시험 변환 스크립트: `design-assets/ufo-ref/ufo_proto.py`(gitignore, 참고용). I01이 그 정식 버전이다.
- 드래곤과 같은 방식을 쓴다. **Python(Pillow+numpy)으로 PNG를 만들어 `app/public/assets/sprites/`에 커밋**하고, 게임은 PNG만 읽는다(빌드에 Python 불필요).
- 자르기 기준은 **돔 바깥 반지름 × 160/176 = 유리 안쪽 반지름**이다. 이것이 종류별 얼굴 창 반지름(설계 단위)에 오도록 배율(`unit`)을 정하고, 돔 중심이 얼굴 창 중심에 오도록 100×100 설계 정사각형을 자른다.
  - 일반·돌진·저격은 T01과 같은 얼굴 창 (50,42) r26을 쓴다.
  - 드론은 안테나가 잘리지 않게 (50,44) r26을 쓴다.
  - 방어형은 큰 방어막 거품이 정사각형 안에 들어가게 (51,45) r24를 쓴다.
  - 그래서 `UFO_FACE`를 종류별 표로 바꾼다.
- 방어형 "방어막"과 "깨짐" 그림은 같은 얼굴 창 (51,45) r24에 맞춰 자른다. 방어막이 깨지는 순간 텍스처가 바뀌어도 기체가 제자리에 있다(시험 확인: 두 PNG의 (43,40) 픽셀이 모두 외계인 초록).
- 텍스처 키·크기(`UFO_SIZE`)·몸통 원(`UFO_BODY`)·회전은 T01 그대로 둔다.
- T01의 Graphics UFO 코드(`ellipsePoints`, `drawAlienFace`, `drawUfo`, `ufoTexture`)와 `UFO_PALETTE`는 삭제한다.

## Implementation

### I01. 스프라이트 만들기 (`prepare-sprites.py`)

- Related Files:
  - `app/scripts/prepare-sprites.py` :: `UFO_*` 상수, `ufo_keyed`, `ufo_sprites`, `main` — modify
  - 원본(read-only, gitignore):
    - `design-assets/ufo-ref/ufo-reference.png`: 2172×724. 배경은 단색 남색 ≈ (10,16,47). y ≥ 615에는 한글 라벨이 있다.
    - `design-assets/ufo-ref/ufo-reference-2.png`: 2172×724. 배경 ≈ (4,10,44). y ≥ 605에는 한글 라벨이 있다.
  - 출력(new, 커밋):
    - `app/public/assets/sprites/enemy-ufo-normal.png`, `enemy-ufo-charger.png`, `enemy-ufo-sniper.png` — 각 72×72
    - `enemy-ufo-drone.png` — 52×52
    - `enemy-ufo-defender.png`, `enemy-ufo-defender-broken.png` — 각 84×84

#### Details
- 상단 docstring을 고친다.
  - "Needs Pillow." → "Needs Pillow and numpy."
  - 처리 목록에 한 줄 추가: "- enemy UFOs are cut from design-assets/ufo-ref/ufo-reference*.png (navy background keyed out), each dome aligned to the game's face window"
  - `import numpy as np`를 추가한다.
- 상수와 함수(그대로 옮긴다):
  ```python
  # enemy UFOs: cut from two illustrations. Each crop is the game's 100x100 design square (app/src/logic/ufoArt.ts):
  # the dome's inner glass (outer radius x UFO_GLASS) maps onto the kind's face window, so photos fit the dome later.
  UFO_SOURCES = {  # name: (file, background colour, first label row)
      'A': (SRC / 'ufo-ref' / 'ufo-reference.png', (10, 16, 47), 615),
      'B': (SRC / 'ufo-ref' / 'ufo-reference-2.png', (4, 10, 44), 605),
  }
  UFO_KEY = (14, 60)  # colour distance from the background: <= 14 transparent, >= 60 opaque, soft in between
  UFO_GLASS = 160 / 176  # inner glass radius / outer dome radius
  # sprite: (source, dome centre px, dome outer radius px, face window (cx, cy, r) in design units = ufoArt.ts UFO_FACE)
  UFO_SHIPS = {
      'normal': ('A', (381, 290), 176, (50, 42, 26)),
      'charger': ('A', (1086, 290), 176, (50, 42, 26)),
      'sniper': ('A', (1787, 290), 176, (50, 42, 26)),
      'drone': ('B', (395.5, 318), 114.5, (50, 44, 26)),
      'defender': ('B', (1057.5, 270), 170.5, (51, 45, 24)),  # with the shield bubble
      'defender-broken': ('B', (1736.5, 270), 173.5, (51, 45, 24)),  # same face window: no jump when the shield breaks
  }
  UFO_SIZE = {'normal': 36, 'charger': 36, 'sniper': 36, 'drone': 26, 'defender': 42, 'defender-broken': 42}  # 1x units (= UFO_SIZE)


  def ufo_keyed(path, bg, labels_y):
      """Whole illustration as RGBA: background keyed out, edge colours un-mixed from it, labels removed."""
      im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
      bg = np.array(bg, np.float32)
      d = np.sqrt(((im - bg) ** 2).sum(-1))
      lo, hi = UFO_KEY
      alpha = np.clip((d - lo) / (hi - lo), 0, 1)
      a3 = alpha[..., None]
      rgb = np.clip(np.where(a3 > 0.01, (im - bg * (1 - a3)) / np.maximum(a3, 0.01), 0), 0, 255)
      rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
      rgba[labels_y:] = 0
      return Image.fromarray(rgba, 'RGBA')


  def ufo_sprites():
      full = {name: ufo_keyed(*src) for name, src in UFO_SOURCES.items()}
      for kind, (src, (cx, cy), r_out, (fx, fy, fr)) in UFO_SHIPS.items():
          unit = r_out * UFO_GLASS / fr  # source px per design unit
          x0, y0 = cx - fx * unit, cy - fy * unit
          im = full[src].crop((round(x0), round(y0), round(x0 + 100 * unit), round(y0 + 100 * unit)))  # outside = transparent
          px = UFO_SIZE[kind] * DENSITY
          save(f'enemy-ufo-{kind}.png', finalize(im.resize((px, px), Image.LANCZOS)))
  ```
  - `finalize`는 기존 함수(알파 < 40 → 0)를 쓴다. 방어형 자르기는 위쪽이 그림 밖(y0 < 0)으로 나가는데, PIL `crop`이 그 부분을 투명으로 채우므로 괜찮다.
- `main()` 끝(불꽃 저장 뒤)에 `ufo_sprites()` 호출을 추가한다.
- 실행: 저장소 루트에서 `python3 -I app/scripts/prepare-sprites.py`.
- 실행 후 `git status app/public/assets/sprites`에는 **새 `enemy-ufo-*.png` 6개만** 보여야 한다. 기존 드래곤·브레스 PNG가 바뀌어 보이면 `git checkout -- <그 파일>`로 되돌리고 보고한다.

### I02. 종류별 얼굴 창 (`ufoArt.ts`)

- Related Files:
  - `app/src/logic/ufoArt.ts` :: `UFO_FACE`, `ufoFaceCircle`, `UfoPalette`·`UFO_PALETTE`(삭제) — modify
  - `app/test/logic/ufoArt.test.ts` — modify

#### Details
```ts
/** face window (photo slot = the dome's inner glass) in design space, per kind; matches prepare-sprites.py UFO_SHIPS */
export const UFO_FACE: Record<ShipKind, { cx: number; cy: number; r: number }> = {
  normal: { cx: 50, cy: 42, r: 26 },
  charger: { cx: 50, cy: 42, r: 26 },
  sniper: { cx: 50, cy: 42, r: 26 },
  drone: { cx: 50, cy: 44, r: 26 },
  defender: { cx: 51, cy: 45, r: 24 }, // smaller: the shield bubble has to fit in the square
};

export function ufoFaceCircle(kind: ShipKind, density: number): { cx: number; cy: number; r: number } {
  const k = (UFO_SIZE[kind] * density) / UFO_DESIGN;
  const f = UFO_FACE[kind];
  return { cx: f.cx * k, cy: f.cy * k, r: f.r * k };
}
```
- `UfoPalette`·`UFO_PALETTE`는 삭제한다. 남은 사용처가 없는지 `grep -rn "UFO_PALETTE\|UfoPalette" src test`로 확인한다.
- 테스트 수정:
  - "drone face window in texture px": `ufoFaceCircle('drone', 2)` → `{ cx: 26, cy: 22.88, r: 13.52 }`.
  - "the face window sits inside the hit circle": `UFO_FACE[kind]`로 종류별로 확인한다.
    - defender: 거리 √(1²+5²)=5.10 + 24 ≤ 46
    - drone: 12 + 26 ≤ 40
    - 나머지: 14 + 26 ≤ 40
  - 추가: `ufoFaceCircle('defender', 2)` → k=0.84 → `{ cx: 42.84, cy: 37.8, r: 20.16 }`.

### I03. 캔버스 합성 모듈 `ufoCanvas.ts`

- Related Files:
  - `app/src/art/ufoCanvas.ts` :: `composeUfo`, `FaceDrawer`, `FaceWindow` — new. 폴더 `app/src/art/`를 새로 만든다. Phaser import 금지, DOM Canvas만 쓴다.

#### Details
```ts
// Builds enemy UFO textures from the prepared sprites (DOM canvas, no Phaser). Design space 100x100.
import { UFO_DESIGN } from '../logic/ufoArt';

type Ctx = CanvasRenderingContext2D;

/** face window in design space (UFO_FACE[kind]) */
export interface FaceWindow {
  cx: number;
  cy: number;
  r: number;
}

/** Paints a replacement face (design space, already clipped to the window). T03 photos use this. */
export type FaceDrawer = (ctx: Ctx, win: FaceWindow) => void;

function circle(ctx: Ctx, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
}

/** Glass reflections over a replaced face (the sprite's own glass is covered by it); scaled to the window. */
function glassOver(ctx: Ctx, w: FaceWindow): void {
  const k = w.r / 26;
  ctx.save();
  circle(ctx, w.cx, w.cy, w.r);
  ctx.clip();
  const g = ctx.createLinearGradient(0, w.cy - w.r, 0, w.cy + w.r);
  g.addColorStop(0, 'rgba(255,255,255,0.18)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,30,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(w.cx - w.r, w.cy - w.r, w.r * 2, w.r * 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3 * k;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(w.cx, w.cy, 21.5 * k, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  circle(ctx, w.cx + 16 * k, w.cy - 12 * k, 2 * k);
  ctx.fill();
}

/**
 * One enemy UFO texture in a px x px canvas:
 * 1. base sprite
 * 2. optional shield sprite on top at `shieldOpacity` (defender stages; same face window as the base)
 * 3. optional replacement face clipped to the window, then glass reflections
 */
export function composeUfo(
  ctx: Ctx,
  px: number,
  win: FaceWindow,
  base: CanvasImageSource,
  shield?: CanvasImageSource,
  shieldOpacity = 0,
  face?: FaceDrawer,
): void {
  ctx.drawImage(base, 0, 0, px, px);
  if (shield && shieldOpacity > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, shieldOpacity);
    ctx.drawImage(shield, 0, 0, px, px);
    ctx.restore();
  }
  if (!face) return;
  ctx.save();
  ctx.scale(px / UFO_DESIGN, px / UFO_DESIGN);
  ctx.save();
  circle(ctx, win.cx, win.cy, win.r);
  ctx.clip();
  face(ctx, win);
  ctx.restore();
  glassOver(ctx, win);
  ctx.restore();
}
```

### I04. BootScene: 스프라이트 불러오기와 텍스처 합성

- Related Files:
  - `app/src/scenes/BootScene.ts` — modify
    - 삭제: `ellipsePoints`, `drawAlienFace`, `drawUfo`, `ufoTexture`, `TEXTURES`의 UFO 8항목
    - 신규: `UFO_SPRITES`, `UFO_TEXTURES`, `createUfoTexture`
    - 수정: `preload`, `create`

#### Details
1. 지울 것:
   - T01의 `ellipsePoints`, `drawAlienFace`, `drawUfo`, `ufoTexture` 함수
   - `TEXTURES`의 `ufoTexture(...)` 8줄(남는 것: 탄·아이템·코인·메테오 등)
   - import의 `UFO_PALETTE`, `UFO_DESIGN`(안 쓰게 되면)
   - 유지: `UFO_SIZE`, `defenderRingAlpha`, `type ShipKind`
2. 추가:
   ```ts
   import { composeUfo, type FaceDrawer } from '../art/ufoCanvas';
   import { UFO_FACE, UFO_SIZE } from '../logic/ufoArt';

   /** prepared UFO sprites (app/public/assets/sprites/enemy-ufo-<name>.png), loaded as `ufo-sprite-<name>` */
   const UFO_SPRITES = ['normal', 'charger', 'sniper', 'drone', 'defender', 'defender-broken'] as const;
   const spriteKey = (name: (typeof UFO_SPRITES)[number]): string => `ufo-sprite-${name}`;

   /** Enemy UFO textures: [texture key, kind, shield opacity (defender: over the broken sprite)]. Exported for T03. */
   export const UFO_TEXTURES: [string, ShipKind, number][] = [
     [TextureKeys.Enemy, 'normal', 0],
     [TextureKeys.EnemyCharger, 'charger', 0],
     [TextureKeys.EnemySniper, 'sniper', 0],
     [TextureKeys.EnemyDrone, 'drone', 0],
     [TextureKeys.EnemyDefender, 'defender', defenderRingAlpha(3) / defenderRingAlpha(3)], // 1: the shield art as is
     [TextureKeys.EnemyDefenderS2, 'defender', defenderRingAlpha(2) / defenderRingAlpha(3)], // ≈ 0.76
     [TextureKeys.EnemyDefenderS1, 'defender', defenderRingAlpha(1) / defenderRingAlpha(3)], // ≈ 0.52
     [TextureKeys.EnemyDefenderBroken, 'defender', 0], // same size: swapping keeps the body
   ];

   /** One enemy texture (UFO_SIZE x RENDER_SCALE px square): sprite, shield layer, optional replacement face. */
   export function createUfoTexture(textures: Phaser.Textures.TextureManager, key: string, kind: ShipKind, shieldOpacity: number, face?: FaceDrawer): void {
     if (textures.exists(key)) textures.remove(key);
     const px = UFO_SIZE[kind] * RENDER_SCALE;
     const tex = textures.createCanvas(key, px, px);
     if (!tex) return;
     const img = (name: (typeof UFO_SPRITES)[number]) => textures.get(spriteKey(name)).getSourceImage() as HTMLImageElement;
     const base = img(kind === 'defender' ? 'defender-broken' : kind);
     const shield = kind === 'defender' ? img('defender') : undefined;
     composeUfo(tex.context, px, UFO_FACE[kind], base, shield, shieldOpacity, face);
     tex.refresh(); // upload to the GPU
   }
   ```
   - `kind`의 타입은 `ShipKind`이고 `'normal' | 'charger' | 'sniper' | 'drone'`은 `UFO_SPRITES` 이름과 같다. 타입이 좁혀지지 않으면 `img(kind as (typeof UFO_SPRITES)[number])`로 캐스팅한다.
3. `preload()` 끝에 추가:
   ```ts
   // enemy UFOs (design-assets/ufo-ref); textures are composed in create()
   for (const name of UFO_SPRITES) this.load.image(spriteKey(name), `${base}enemy-ufo-${name}.png`);
   ```
4. `create()`의 `TEXTURES` 루프 바로 뒤에 추가:
   ```ts
   for (const [key, kind, op] of UFO_TEXTURES) createUfoTexture(this.textures, key, kind, op);
   ```
- enemies.ts(`setTexture`, `setCircle`)는 바꾸지 않는다. 텍스처 크기가 T01과 같아서 몸통 원이 그대로 맞는다.
- 회전도 그대로 둔다. 그림의 "앞"은 아래쪽이다(저격형의 빨간 빛이 아래에 있음).

### I05. 검증과 결과 이미지

- Related Files:
  - `app/e2e/enemies.mjs` — modify. T01의 'non-boss enemies: UFO textures with circle bodies' 체크 바로 뒤에 추가한다.

#### Details
```js
// reference-art UFOs: alien face in the window; the defender bubble shows only while shielded and the ship never moves
const art = await t.game((s) => {
  const p = (key, x, y) => { const c = s.textures.getPixel(x, y, key); return c ? { r: c.r, g: c.g, b: c.b, a: c.alpha } : { r: 0, g: 0, b: 0, a: 0 }; };
  return {
    face: p('enemy', 36, 32), // normal: window centre (50, 42) x 0.72, slightly low = the alien's face
    bubble: p('enemy-defender', 4, 42), // bubble rim at design ~(4.5, 50); the dome/disc do not reach it
    bubbleS1: p('enemy-defender-s1', 4, 42),
    broken: p('enemy-defender-broken', 4, 42),
    alienShield: p('enemy-defender', 43, 40), // defender window (51, 45) x 0.84 ≈ (43, 38): alien in both
    alienBroken: p('enemy-defender-broken', 43, 40),
    srcLoaded: ['normal', 'charger', 'sniper', 'drone', 'defender', 'defender-broken'].every((k) => s.textures.exists(`ufo-sprite-${k}`)),
  };
});
const green = (c) => c.g > c.r && c.g > c.b && c.a > 200;
t.check('reference-art UFOs: alien in the window, defender bubble fades by stage and is gone when broken',
  art.srcLoaded && green(art.face) && green(art.alienShield) && green(art.alienBroken)
  && art.bubble.a > 200 && art.bubbleS1.a > 0 && art.bubbleS1.a < art.bubble.a && art.broken.a === 0, art);
```
- 시험 변환 PNG로 확인한 값:
  - `enemy-ufo-defender.png` (4,42) = (184,245,255,254)
  - `enemy-ufo-defender-broken.png` (4,42) = 투명
  - 두 PNG의 (43,40) = 초록
  - 일반형 (36,32) = (158,230,106)
- **결과 이미지 필수**(메모리: 그림이 바뀌면 이미지로 보여 줄 것).
  1. 구현 후 게임에서 8개 텍스처를 뽑아 확대본과 실제 크기를 나란히 놓은 시트를 `design-assets/ufo-ref/t02-result.png`로 만든다.
     - 방식은 T01 `t01-result.png`와 같다: e2e lib `open()` → `start()` → `textures.get(k).getSourceImage()`를 dataURL로 → `t.page.setContent` → screenshot. 임시 스크립트는 지운다.
  2. 이 이미지와 `app/e2e/out/enemies-mix.png`, `app/e2e/out/boss-fortress-drones.png`를 `open`으로 띄운다.
  3. 보고에 전체 경로를 적는다.
  - 결과는 `ufo-ref-preview-2.png`와 같아 보여야 한다.

## Acceptance Criteria
- [ ] `app/public/assets/sprites/enemy-ufo-*.png` 6개가 생긴다(72/72/72/52/84/84 px). 다른 스프라이트는 바뀌지 않는다.
- [ ] 게임 속 7종이 참고 그림과 같아 보인다. 방어형은 방어막이 단계마다 흐려지고, 깨지면 "깨짐" 그림이 된다. 이때 기체 위치는 그대로다.
- [ ] 텍스처 키·크기·몸통 원·회전은 T01과 같다(T01 UFO 체크 통과).
- [ ] T01 Graphics UFO 코드와 `UFO_PALETTE`가 남아 있지 않다. `UFO_FACE`는 종류별 표다.
- [ ] 결과 이미지 3장을 띄워 보여 준다.
- [ ] FPS ≥ 55.

## Validation
- `python3 -I app/scripts/prepare-sprites.py` (저장소 루트) — `enemy-ufo-*.png` 6줄이 출력되고, `git status`에는 새 PNG 6개만 보인다.
- `cd app && npm test && npm run build` — 통과(ufoArt 테스트 수정분 포함, 미사용 import 없음).
- `cd app && node e2e/run-all.mjs` — 전부 통과(새 체크 포함). "100s has defender"는 무작위라 가끔 실패하므로, 실패하면 `node e2e/run-all.mjs enemies`를 다시 돌려 확인한다.
- 결과 이미지를 눈으로 확인한다.

## Commit Message
```text
feat(enemies): UFO sprites cut from the reference illustrations

Plan: 2026-12-09-ufo-enemies
Phase: P01-ufo-enemies
Task: T02-ufo-sprites

- prepare-sprites.py keys out the navy background of design-assets/ufo-ref/*.png and
  cuts 6 UFO sprites, each dome aligned to the game's face window
- art/ufoCanvas.ts composes the 8 enemy textures; defender shield stages fade the
  shield art over the broken one (the ship never moves)
- UFO_FACE is per kind; the procedural Graphics UFO and its palette are removed
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
