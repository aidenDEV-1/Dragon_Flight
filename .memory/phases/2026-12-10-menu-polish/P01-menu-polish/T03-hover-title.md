# Task: T03 호버 도우미 + 시작 화면 3버튼

## Status: done

## Goal
시작 화면의 명예의 전당 입구(359,246 / 362×80), 상점(359,432 / 194×50), START(359,526 / 430×84) 위에 마우스를 올리면 그 버튼 그림이 1.06배로 커지며 밝아지고, 양옆에 금색 화살표(▶ 버튼 ◀)가 나타나 앞뒤로 살짝 움직인다. 벗어나면 120ms에 원래대로. 설명서 창이 열려 있으면 켜지지 않는다. T04가 같은 도우미를 상점·명예의 전당에 쓴다.

## Decision Summary
- [D01](../../../decisions/2026-12-10-menu-polish.md): 시안 B(커짐+밝아짐) + 양옆 화살표. 버튼은 배경 그림에 그려져 있으므로 배경 텍스처에서 버튼 부분 프레임을 잘라 이미지로 겹쳐 키운다.
- [D03](../../../decisions/2026-12-10-menu-polish.md): 설명서 창 동안 금지·창 열 때 즉시 끔. 버튼 위 글자도 같이 커짐. START 글자(맥박 tween 있음)는 크기 대상에서 뺀다.

## Implementation

### I01. `hover.ts` 새 파일

- Related Files:
  - `app/src/scenes/hover.ts` :: `HOVER`, `HoverBox`, `HoverOptions`, `Hover`, `addHover` — new
  - `app/src/logic/artScale.ts` :: `RENDER_SCALE` (=2) — read-only. 화면 배경은 `setOrigin(0).setScale(1 / RENDER_SCALE)`로 깔려 있어 월드 좌표 ×2 = 텍스처 px.

#### Details
- **Signatures & Types**:
  ```typescript
  import Phaser from 'phaser';
  import { RENDER_SCALE } from '../logic/artScale';

  export const HOVER = {
    scale: 1.06,
    shine: 0.25, // alpha of the ADD copy of the button art (about 1.25x brightness)
    fadeMs: 120,
    arrow: { gap: 12, w: 11, h: 18, color: 0xffd54f, outline: 0x1a0608, bobPx: 4, bobMs: 380 },
    artDepth: -0.5, // above the screen art (-1), under the texts (0)
    arrowDepth: 5, // under the title guide (10)
  } as const;

  export type HoverBox = { x: number; y: number; w: number; h: number };
  type Movable = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;

  export type HoverOptions = {
    /** texture key of the screen art the button is painted in: its piece is lifted, scaled and brightened */
    art?: string;
    /** objects that grow with the button (texts, drawn boxes): scaled and pushed out from the box centre */
    grow?: Movable[];
    /** asked on pointerover; false keeps the hover off */
    enabled?: () => boolean;
  };

  export type Hover = {
    /** 0 = off, 1 = fully on (e2e reads it) */
    readonly amount: number;
    /** turn off at once (no fade) */
    off(): void;
    arrows: [Phaser.GameObjects.Graphics, Phaser.GameObjects.Graphics];
    art?: Phaser.GameObjects.Image;
  };

  export function addHover(scene: Phaser.Scene, zone: Phaser.GameObjects.GameObject, b: HoverBox, opts: HoverOptions = {}): Hover;
  ```
- **Execution Flow / Logic** (`addHover`):
  1. 그림 조각(옵션 `art`가 있을 때):
     ```typescript
     const R = RENDER_SCALE;
     const tex = scene.textures.get(opts.art);
     const frame = `hover-${b.x}-${b.y}-${b.w}-${b.h}`;
     if (!tex.has(frame)) tex.add(frame, 0, Math.round((b.x - b.w / 2) * R), Math.round((b.y - b.h / 2) * R), Math.round(b.w * R), Math.round(b.h * R));
     const art = scene.add.image(b.x, b.y, opts.art, frame).setScale(1 / R).setDepth(HOVER.artDepth).setVisible(false);
     const shine = scene.add.image(b.x, b.y, opts.art, frame).setScale(1 / R).setDepth(HOVER.artDepth).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setVisible(false);
     ```
     - 프레임은 텍스처에 한 번만 추가(장면 재시작 때 `tex.has`로 중복 방지; 같은 이름으로 다시 `add`하면 Phaser가 null을 돌려줌).
  2. 화살표 2개: 각각 자기 x에 놓인 Graphics, (0,0) 기준으로 그린다.
     ```typescript
     const A = HOVER.arrow;
     const arrow = (dir: 1 | -1) => { // dir 1 = points right (left arrow)
       const g = scene.add.graphics().setDepth(HOVER.arrowDepth).setAlpha(0).setVisible(false);
       g.fillStyle(A.color, 1).lineStyle(2, A.outline, 1);
       const pts = [new Phaser.Math.Vector2(-dir * A.w / 2, -A.h / 2), new Phaser.Math.Vector2(dir * A.w / 2, 0), new Phaser.Math.Vector2(-dir * A.w / 2, A.h / 2)];
       g.fillPoints(pts, true).strokePoints(pts, true);
       return g;
     };
     const half = (b.w * HOVER.scale) / 2 + A.gap + A.w / 2;
     const left = arrow(1).setPosition(b.x - half, b.y);
     const right = arrow(-1).setPosition(b.x + half, b.y);
     ```
  3. 화살표 앞뒤 움직임: 장면 내내 도는 counter tween 하나(보일 때만 의미 있음):
     ```typescript
     scene.tweens.addCounter({ from: 0, to: A.bobPx, duration: A.bobMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
       onUpdate: (tw) => { const d = tw.getValue() ?? 0; left.x = b.x - half + d; right.x = b.x + half - d; } });
     ```
  4. 키우기 대상 기준값 저장: `const grow = (opts.grow ?? []).map((o) => ({ o, x: o.x, y: o.y, sx: o.scaleX, sy: o.scaleY }));`
  5. 적용 함수(p = 0..1):
     ```typescript
     let amount = 0;
     const apply = (p: number) => {
       amount = p;
       const k = 1 + (HOVER.scale - 1) * p;
       const on = p > 0;
       if (art) { art.setVisible(on).setScale(k / R); shine!.setVisible(on).setScale(k / R).setAlpha(HOVER.shine * p); }
       for (const g of [left, right]) g.setVisible(on).setAlpha(p);
       for (const s of grow) s.o.setPosition(b.x + (s.x - b.x) * k, b.y + (s.y - b.y) * k).setScale(s.sx * k, s.sy * k);
     };
     ```
  6. 페이드: 직전 페이드를 멈추고 현재 값에서 목표로.
     ```typescript
     let fade: Phaser.Tweens.Tween | undefined;
     const to = (target: number) => {
       fade?.stop();
       fade = scene.tweens.addCounter({ from: amount, to: target, duration: HOVER.fadeMs, onUpdate: (tw) => apply(tw.getValue() ?? target) });
     };
     zone.on('pointerover', () => { if (opts.enabled?.() ?? true) to(1); });
     zone.on('pointerout', () => to(0));
     ```
     - `killTweensOf`를 쓰지 않는다: grow 대상에 다른 tween이 걸려 있으면 함께 죽는다.
     - counter의 마지막 onUpdate가 정확히 target 값을 주므로 끝나면 amount는 0 또는 1.
  7. 반환:
     ```typescript
     return { get amount() { return amount; }, off: () => { fade?.stop(); apply(0); }, arrows: [left, right], art };
     ```
  - zone은 이미 `setInteractive`된 객체여야 한다(호출 쪽 책임). 장면 종료 시 객체·tween은 장면과 함께 정리된다.

### I02. 시작 화면 적용

- Related Files:
  - `app/src/scenes/TitleScene.ts` :: `TitleScene.hovers`, `create`, `openGuide` — modify
  - `app/src/scenes/TitleScene.ts` :: `TITLE_LAYOUT` — read-only

#### Details
- import: `import { addHover, type Hover } from './hover';`
- 필드(공개, e2e용): `hovers = {} as Record<'hof' | 'shop' | 'start', Hover>;` — `create()` 앞부분 `this.state = 'menu'` 옆에서 `this.hovers = {} as Record<'hof' | 'shop' | 'start', Hover>;`로 다시 비운다(장면 재사용 때 파괴된 객체 참조 방지).
- 글자 객체를 변수로 받는다: `hofTitle`(명예의 전당), `hofSub`(순위 · 기록 보기), `shopLabel`(상점). `startLabel`은 이미 변수.
- 지금의 `zone` 도우미와 세 호출을 바꾼다:
  ```typescript
  const menu = () => this.state === 'menu';
  const zone = (name: 'hof' | 'shop' | 'start', grow: Phaser.GameObjects.Text[], onClick: () => void) => {
    const b = L[name];
    const z = this.add.zone(b.x, b.y, b.w, b.h).setInteractive({ useHandCursor: true }).on('pointerdown', onClick);
    this.hovers[name] = addHover(this, z, b, { art: TextureKeys.ScreenTitle, grow, enabled: menu });
  };
  zone('hof', [hofTitle, hofSub], () => this.go(SceneKeys.HallOfFame));
  zone('shop', [shopLabel], () => this.go(SceneKeys.Shop));
  zone('start', [], () => this.openGuide()); // the START label already pulses its scale: not grown here
  ```
- `openGuide()`의 `this.guide.setVisible(true);` 다음: `Object.values(this.hovers).forEach((h) => h.off());`
- 함정:
  - 그림 조각(depth -0.5)은 글자(depth 0) 아래, 화살표(5)는 설명서(10) 아래.
  - START 판은 x 144~574(430폭)라 화살표가 판 밖 x 약 120·598에 온다(화면 720 안).
  - 명예의 전당 입구는 362폭이라 화살표 x 약 156·562 — 배경 기둥 안쪽.

### I03. e2e

- Related Files:
  - `app/e2e/hof.mjs` — modify (Title로 ESC 복귀·`await t.sleep(150)` 직후, `title.png` 스크린샷 전)

#### Details
  ```js
  const hv = () => t.page.evaluate(() => { const h = window.__SKY_GAME__.scene.getScene('Title').hovers; return { hof: h.hof.amount, shop: h.shop.amount, start: h.start.amount, arrow: h.hof.arrows[0].visible, art: Math.round(h.hof.art.scaleX * 1000) / 1000 }; });
  await t.page.mouse.move(359, 246); await t.sleep(250);
  const hv1 = await hv();
  await t.page.screenshot({ path: `${OUT}/title-hover-hof.png` });
  await t.page.mouse.move(359, 526); await t.sleep(250);
  const hv2 = await hv();
  await t.page.screenshot({ path: `${OUT}/title-hover-start.png` });
  await t.page.mouse.move(40, 740); await t.sleep(250);
  const hv3 = await hv();
  t.check('title hover: the button grows (1.06) with arrows, follows the pointer, off outside',
    hv1.hof === 1 && hv1.arrow && hv1.art === 0.53 && hv1.shop === 0 && hv2.start === 1 && hv2.hof === 0 && hv3.hof + hv3.shop + hv3.start === 0, { hv1, hv2, hv3 });
  ```
  (0.53 = 1.06 / RENDER_SCALE 2.)
- Space로 설명서를 연 뒤(`state === 'guide'` check 직후):
  ```js
  await t.page.mouse.move(359, 246); await t.sleep(250);
  const hv4 = await hv();
  t.check('no hover while the guide is open', hv4.hof === 0 && hv4.start === 0, hv4);
  ```
  (마우스 이동은 클릭이 아니므로 게임이 시작되지 않는다. 그다음 `sleep(150)`·Space는 그대로.)

### 실행 중 바뀐 점 (2026-12-10)
- 화면 텍스처에 프레임을 추가하지 않는다: Phaser `Texture.add`는 처음 추가한 프레임을 그 텍스처의 기본 프레임(firstFrame)으로 만들어, 다시 연 시작 화면의 배경이 버튼 조각만 그렸다. 대신 `liftPiece()`가 버튼 판(보석 포함 `reach` + 깃털 8px)을 별도 캔버스 텍스처로 복사하고 가장자리를 그림자 흐림 마스크로 부드럽게 한다(딱딱한 사각형·잘린 보석 해결).
- `TITLE_LAYOUT.reach`: hof {186,48}, shop {108,29}, start {238,55} — 그림에서 잰 판+보석 반폭. 화살표 위치도 reach 기준.
- e2e: 두 번째 방문에서 배경 폭 720 확인 검사 추가.

## Acceptance Criteria
- [ ] 세 버튼 각각 마우스 아래에서만 커지고 밝아지며 양옆 화살표가 움직인다. 글자도 같이 커진다(START 글자는 원래 맥박만).
- [ ] 설명서 창이 열린 동안은 아무 버튼도 반응하지 않는다.
- [ ] 클릭 동작은 그대로(shop/hof e2e 기존 검사 통과).

## Validation
- `cd app && npx tsc --noEmit && npx vitest run` — 통과.
- `node app/e2e/hof.mjs && node app/e2e/shop.mjs` — PASS.
- 결과 이미지: `title-hover-hof.png`·`title-hover-start.png`를 나란히 `design-assets/hover-t03.png`로 붙여 `open`.

## Commit Message
```text
feat(screens): title buttons grow, brighten and point with arrows on hover

Plan: 2026-12-10-menu-polish
Phase: P01-menu-polish
Task: T03-hover-title

- hover.ts lifts the button's piece of the screen art, scales it 1.06x with an additive
  copy and shows bobbing gold arrows on both sides
- Title: hall of fame, shop and START react under the pointer, never while the guide is open
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: bc543c9
