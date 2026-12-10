# Task: T04 상점·명예의 전당 호버

## Status: done

## Goal
상점의 방패·궁극기 카드와 돌아가기 판, 명예의 전당의 순위·기록 탭과 "← 돌아가기" 글자에 T03과 같은 호버(1.06배 커짐 + 밝아짐 + 양옆 화살표)가 붙는다.

## Decision Summary
- [D01·D02](../../../decisions/2026-12-10-menu-polish.md): T03의 `addHover` 사용. 상점 카드·돌아가기는 배경 그림(ScreenShop) 조각을 키운다. 명예의 전당 탭은 도형 사각형이라 그림 조각 대신 사각형+글자를 키우고 흰 ADD 막으로 밝힌다.
- 탭 두 개가 붙어 있어 화살표가 이웃 탭에 겹치므로 탭 간격을 넓히고(310/410 → 290/430) 탭의 화살표 간격을 좁힌다(12 → 8).

## Implementation

### I01. hover.ts 옵션 2개 추가

- Related Files:
  - `app/src/scenes/hover.ts` :: `HoverOptions`, `addHover` — modify (T03에서 만듦)

#### Details
- `HoverOptions`에 추가:
  ```typescript
  /** no art to lift (drawn boxes): a white additive box over `b` brightens it instead */
  shineBox?: boolean;
  /** space between the button edge and each arrow (default HOVER.arrow.gap) */
  arrowGap?: number;
  ```
- `addHover`:
  - `const half = (b.w * HOVER.scale) / 2 + (opts.arrowGap ?? A.gap) + A.w / 2;`
  - `shineBox`일 때:
    ```typescript
    const box = opts.shineBox
      ? scene.add.rectangle(b.x, b.y, b.w, b.h, 0xffffff, 1).setBlendMode(Phaser.BlendModes.ADD).setDepth(HOVER.arrowDepth - 1).setAlpha(0).setVisible(false)
      : undefined;
    ```
    `apply(p)` 안에 `box?.setVisible(on).setScale(k).setAlpha(0.18 * p);`
  - 다른 동작은 T03 그대로.

### I02. 상점

- Related Files:
  - `app/src/scenes/ShopScene.ts` :: `ShopScene.hovers`, `create` — modify
  - `app/src/scenes/ShopScene.ts` :: `SHOP_LAYOUT` — read-only

#### Details
- import: `import { addHover, type Hover } from './hover';`
- 필드(공개): `hovers = {} as Record<ShopItem | 'back', Hover>;` — `create()` 맨 앞에서 같은 식으로 다시 비운다.
- 카드 루프: 글자 4개를 변수로 받은 뒤(이름·설명·가격·`this.ownedTexts[item]`) zone에 붙인다. zone 생성을 글자 생성 뒤로 옮긴다(키울 글자가 먼저 있어야 함):
  ```typescript
  const name = text(x, L.nameY, def.title, 20, GOLD, true);
  const desc = text(x, L.descY, def.desc, 14, '#e8ecf8');
  const price = text(L.priceX[item], L.priceY, `${def.price}`, 20, '#ffe9a8', true);
  this.ownedTexts[item] = text(x, L.ownedY, '', 13, COLORS.muted);
  const card = this.add.zone(x, L.cardY, L.cardW, L.cardH).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.buy(item));
  this.hovers[item] = addHover(this, card, { x, y: L.cardY, w: L.cardW, h: L.cardH }, { art: TextureKeys.ScreenShop, grow: [name, desc, price, this.ownedTexts[item]] });
  ```
  - 함정: 카드 폭 257 → 화살표 half = 136+12+5.5 ≈ 154. 방패 카드(x 219)의 오른쪽 화살표 x ≈ 373, 궁극기 카드(x 500)의 왼쪽 판 가장자리 ≈ 371.5 — 겹침. 카드에는 `arrowGap: -24`를 줘서 화살표를 카드 테두리 안쪽 가장자리에 걸치게 한다(half ≈ 118 → 방패 오른쪽 화살표 x 337, 궁극기 왼쪽 화살표 x 382; 두 카드 사이 빈칸 x 347.5~371.5 밖이라 서로 겹치지 않음). 실행 때 스크린샷으로 확인하고 어색하면 -16~-30 사이에서 조정.
- 돌아가기: 글자를 변수로 받고 그림 조각과 함께 키운다:
  ```typescript
  const backText = text(cx, L.backY, '← 돌아가기 (ESC)', 17, '#e8ecf8');
  const back = this.add.zone(cx, L.backY, L.backW, 44).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.scene.start(SceneKeys.Title));
  this.hovers.back = addHover(this, back, { x: cx, y: L.backY, w: L.backW, h: 44 }, { art: TextureKeys.ScreenShop, grow: [backText] });
  ```

### I03. 명예의 전당

- Related Files:
  - `app/src/scenes/HallOfFameScene.ts` :: `HOF_LAYOUT.tabX`, `HallOfFameScene.hovers`, `create` — modify
  - `app/src/scenes/HallOfFameScene.ts` :: `showTab` — read-only (채움 색만 바꿈, 크기는 안 건드림)

#### Details
- `HOF_LAYOUT.tabX: { rank: 290, records: 430 }` (주석: `// apart enough for the hover arrows`).
- import·필드: `hovers = {} as Record<HofTab | 'back', Hover>;` — `create()` 맨 앞에서 다시 비운다.
- 탭 루프에서 `label` 생성 뒤:
  ```typescript
  this.hovers[t] = addHover(this, box, { x: L.tabX[t], y: L.tabY, w: L.tabW, h: L.tabH }, { grow: [box, label], shineBox: true, arrowGap: 8 });
  ```
  (half = 47.7+8+5.5 ≈ 61: 순위 화살표 x 229·351, 기록 화살표 x 369·491. 탭은 245~335, 385~475라 이웃 탭과 겹치지 않음. 순위 배경 아래 깃발 x 191~216·504~529와도 떨어짐.)
- 돌아가기:
  ```typescript
  const back = text(GAME_WIDTH / 2, L.backY, '← 돌아가기 (ESC)', 15, '#e8ecf8')
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', () => this.scene.start(SceneKeys.Title));
  this.hovers.back = addHover(this, back, { x: GAME_WIDTH / 2, y: L.backY, w: back.width + 16, h: back.height + 6 }, { grow: [back] });
  ```
  - 함정: 글자 자신이 zone이자 grow 대상이다. 글자가 커지면 입력 영역도 같이 커지는데, 그게 맞다(벗어남 판정이 약간 넓어질 뿐).

### I04. e2e

- Related Files:
  - `app/e2e/shop.mjs` — modify (`t.check('title button opens the shop', ...)` 다음)
  - `app/e2e/hof.mjs` — modify (rank 탭 check 다음, 기록 탭 클릭 전; T01에서 기록 탭 클릭은 이미 (410,676)인데 탭이 430으로 옮겨가므로 `(430, 676)`으로 다시 바꾼다)

#### Details
- shop.mjs:
  ```js
  const sh = () => t.page.evaluate(() => { const h = window.__SKY_GAME__.scene.getScene('Shop').hovers; return { shield: h.shield.amount, ult: h.ult.amount, back: h.back.amount }; });
  await t.page.mouse.move(500, 402); await t.sleep(250);
  const sh1 = await sh();
  await t.page.screenshot({ path: `${OUT}/shop-hover.png` });
  await t.page.mouse.move(360, 633); await t.sleep(250);
  const sh2 = await sh();
  t.check('shop hover: the ult card, then back, react alone', sh1.ult === 1 && sh1.shield === 0 && sh2.back === 1 && sh2.ult === 0, { sh1, sh2 });
  ```
  (뒤이은 `mouse.click(219, 402)` 구매 검사는 그대로.)
- hof.mjs:
  ```js
  const hh = () => t.page.evaluate(() => { const h = window.__SKY_GAME__.scene.getScene('HallOfFame').hovers; return { rank: h.rank.amount, records: h.records.amount, back: h.back.amount }; });
  await t.page.mouse.move(430, 676); await t.sleep(250);
  const hh1 = await hh();
  await t.page.screenshot({ path: `${OUT}/hof-hover.png` });
  await t.page.mouse.move(360, 722); await t.sleep(250);
  const hh2 = await hh();
  t.check('hall of fame hover: 기록 tab, then back, react alone', hh1.records === 1 && hh1.rank === 0 && hh2.back === 1 && hh2.records === 0, { hh1, hh2 });
  ```
  그리고 `await t.page.mouse.click(410, 676); // 기록 tab` → `await t.page.mouse.click(430, 676); // 기록 tab`.

### 실행 중 바뀐 점 (2026-12-10)
- T03에서 생긴 `reach` 옵션 사용: `SHOP_LAYOUT.cardReach {131,184}`, `backReach {122,25}`, `cardArrowGap -24`(화살표가 카드 테두리 위).
- shop e2e에 `shop-hover-back.png` 스크린샷 추가.

## Acceptance Criteria
- [ ] 상점 카드(글자 4줄 포함)·돌아가기, 명예의 전당 탭·돌아가기가 마우스 아래에서만 커지고 밝아지며 화살표가 나온다.
- [ ] 화살표가 이웃 카드·이웃 탭과 겹치지 않는다.
- [ ] 구매·탭 전환·ESC·돌아가기 클릭 동작은 그대로.

## Validation
- `cd app && npx tsc --noEmit && npx vitest run` — 통과.
- `node app/e2e/shop.mjs && node app/e2e/hof.mjs` — PASS.
- `node app/e2e/run-all.mjs` — 15개 묶음 통과(알려진 흔들리는 검사는 다시 돌림).
- 결과 이미지: `shop-hover.png`·`hof-hover.png`·`title-hover-hof.png`를 나란히 `design-assets/hover-t04.png`로 붙여 `open`.

## Commit Message
```text
feat(screens): hover on the shop cards and the hall of fame tabs

Plan: 2026-12-10-menu-polish
Phase: P01-menu-polish
Task: T04-hover-shop-hof

- Shop: both cards (with their texts) and the back plate grow with arrows on hover
- Hall of fame: tabs (spread to 290/430) and the back text grow and brighten on hover
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 8f57882
