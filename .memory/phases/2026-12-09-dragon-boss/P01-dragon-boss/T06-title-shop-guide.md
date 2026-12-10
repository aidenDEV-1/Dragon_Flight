# Task: T06 시작·상점 화면 디자인 적용, 명예의 전당 입구, 시작 직전 설명서

## Status: pending

## Goal
- **시작 화면**: codex 배경 위에 각 칸이 맞게 들어간다.
  - 제목
  - 두 번째 칸: **명예의 전당 입구**(클릭 → T05 장면)
  - 최고 기록·보유 코인
  - 상점 버튼
  - START ADVENTURE
- **설명서**: Enter·Space·START 클릭을 하면 바로 시작하지 않고 **조작 설명서 창**이 뜬다. 거기서 Enter·Space·마우스 클릭을 하면 바로 게임이 시작된다.
- **상점**: codex 배경의 두 카드 틀 안에 이름·설명·가격·보유 상태가 들어간다.

## Decision Summary
- 결정 [D05](../../../decisions/2026-12-09-dragon-boss.md)(배경 + 텍스트), [D07](../../../decisions/2026-12-09-dragon-boss.md)(입구·설명서, 다시 하기는 설명서 없음, Q 안내 추가).
- 버튼은 그림에 그려져 있으므로 보이지 않는 `zone`을 그림의 버튼 위치에 깔아 클릭을 받는다. 상자·사각형을 새로 그리지 않는다(설명서 창만 새로 그림).
- 좌표 변환(T03):
  - 시작: 원본 → 월드 (x·0.5985, y·0.5985 − 7)
  - 상점: (x·0.60453, y·0.60453 − 15)

## Implementation

### I01. 배경 불러오기

- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.ScreenTitle`, `TextureKeys.ScreenShop` — `ScreenTitle: 'screen-title', ScreenShop: 'screen-shop',` 추가; modify
  - `app/src/scenes/BootScene.ts` :: `preload` — T05가 만든 `screens` 블록에 두 줄 추가; modify

#### Details
```ts
this.load.image(TextureKeys.ScreenTitle, `${screens}title.jpg`);
this.load.image(TextureKeys.ScreenShop, `${screens}shop.jpg`);
```

### I02. 시작 화면 다시 짜기

- Related Files:
  - `app/src/scenes/TitleScene.ts` :: `TitleScene`, `TITLE_LAYOUT`, `TitleState` — modify(전체 교체)

#### Details
- 원본(1203×1307) 측정 → 월드:

  | 칸 | 원본 중심·범위 | 월드 |
  | :--- | :--- | :--- |
  | 제목 칸 | (600, 237), x 259–939 | (359, 135) |
  | 두 번째 칸(입구) | y 380–465 안쪽, 테두리 포함 x 300–905, y 355–490 | 중심 (359, 246), 362×80 |
  | 세 번째 칸 | 윗줄 y 568, 가운데 금선 590, 아랫줄 610 | 333 / 358 |
  | 상점 버튼 | x 440–765, y 690–775 | 중심 (359, 432), 194×50 |
  | START 버튼 | x 240–960, y 820–960 | 중심 (359, 526), 430×84 |
- 코드 골격:
  ```ts
  export type TitleState = 'menu' | 'guide' | 'leaving';

  /** world coords on screens/title.jpg (design-assets/dragon-main-menu-hof-background.png x 0.5985, y - 7) */
  export const TITLE_LAYOUT = {
    titleY: 135,
    hof: { x: 359, y: 246, w: 362, h: 80 },
    bestY: 333,
    coinsY: 358,
    shop: { x: 359, y: 432, w: 194, h: 50 },
    start: { x: 359, y: 526, w: 430, h: 84 },
    guide: { x: 360, y: 384, w: 520, h: 280 },
    /** inputs right after the guide opens are ignored (the same key/click must not start the game) */
    guideInputDelayMs: 150,
  } as const;

  export class TitleScene extends Phaser.Scene {
    state: TitleState = 'menu';
    private guideOpenedAt = 0;
    private guide!: Phaser.GameObjects.Container;
    ...
    create(): void {
      useHdCamera(this);
      this.state = 'menu'; // scene objects are reused on restart
      const L = TITLE_LAYOUT;
      this.add.image(0, 0, TextureKeys.ScreenTitle).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(-1);
      // text(x, y, value, size, color, bold): origin 0.5, stroke '#1a0608' thickness 3 (same helper as HallOfFameScene)
      text(L.titleY, GAME_TITLE, 36, '#f3d38b', true);
      text(L.hof.y - 10, '명예의 전당', 24, '#f3d38b', true);
      text(L.hof.y + 18, '순위 · 기록 보기', 13, '#c9d1e8');
      const best = loadLocalBest();
      text(L.bestY, best ? `내 최고 기록 ${best.score}점  (처치 ${best.kills} · ${formatClock(best.survivalMs)})` : '아직 기록이 없습니다', 16, best ? '#ffe9a8' : COLORS.muted);
      text(L.coinsY, `보유 코인 ● ${loadCoinBank()}`, 15, '#ffe9a8');
      text(L.shop.y, '상점', 20, '#f3d38b', true);
      const startLabel = text(L.start.y, 'START ADVENTURE', 30, '#1c1206', true).setStroke('#ffe082', 0);
      this.tweens.add({ targets: startLabel, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

      const zone = (b: { x: number; y: number; w: number; h: number }, onClick: () => void) =>
        this.add.zone(b.x, b.y, b.w, b.h).setInteractive({ useHandCursor: true }).on('pointerdown', onClick);
      zone(L.hof, () => this.go(SceneKeys.HallOfFame));
      zone(L.shop, () => this.go(SceneKeys.Shop));
      zone(L.start, () => this.openGuide());

      this.guide = this.buildGuide();
      const kb = this.input.keyboard!;
      const key = () => (this.state === 'menu' ? this.openGuide() : this.startGame());
      kb.on('keydown-ENTER', key);
      kb.on('keydown-SPACE', key);
      this.input.on('pointerdown', () => { if (this.state === 'guide') this.startGame(); }); // anywhere while the guide is open
    }

    /** shop / hall of fame: only from the menu (not while the guide is open) */
    private go(scene: string): void {
      if (this.state !== 'menu') return;
      this.state = 'leaving';
      this.scene.start(scene);
    }

    private openGuide(): void {
      if (this.state !== 'menu') return;
      this.state = 'guide';
      this.guideOpenedAt = this.time.now;
      this.guide.setVisible(true);
    }

    private startGame(): void {
      if (this.state !== 'guide' || this.time.now - this.guideOpenedAt < TITLE_LAYOUT.guideInputDelayMs) return;
      this.state = 'leaving';
      this.scene.start(SceneKeys.Game);
    }
  }
  ```
- `buildGuide()`: depth 10, 처음엔 `setVisible(false)`. 들어가는 것:
  1. 화면 전체 `rectangle(360, 384, 720, 768, 0x000000, 0.6)`
  2. 창 `rectangle(L.guide.x, L.guide.y, L.guide.w, L.guide.h, 0x0b1030, 0.96).setStrokeStyle(3, 0xd4a640, 1)`, 안쪽 테두리 `rectangle(같은 중심, w-14, h-14).setStrokeStyle(1, 0xd4a640, 0.5)`(채움 없음: `setFillStyle()` 생략하고 `this.add.rectangle(x, y, w, h)` 후 `isFilled = false`)
  3. 텍스트(가운데 정렬):
     - y 274 `조작 설명` 24px 굵게 `#f3d38b`
     - y 318·346·374·402·430 (17px `#e8ecf8`):
       - `이동: 방향키 / WASD`
       - `대쉬: Shift (방향키와 함께)`
       - `궁극기: Space`
       - `쉴드 아이템(상점): Q`
       - `일시정지: ESC`
     - y 486 `Enter / Space / 클릭으로 시작` 17px 굵게 `#ffd54f`. 이 줄은 `this.tweens.add({ targets, alpha: 0.35, duration: 500, yoyo: true, repeat: -1 })`로 깜박인다.
- 같은 키 입력이 두 번 처리되지 않게 하는 방법:
  - 상태(`menu → guide → leaving`)를 둔다.
  - 설명서가 열린 뒤 150ms 동안 들어온 입력은 무시한다.
  - 이 둘이 없으면 START 클릭(`pointerdown`)이 zone과 장면 전체 `pointerdown`에 함께 들어와 설명서를 건너뛸 수 있다.
- `kb.on`은 장면이 바뀌면 Phaser가 키보드 리스너를 정리한다(장면별 KeyboardPlugin). 예전 코드의 `once`는 쓰지 않는다(설명서 단계 때문에 두 번 받아야 함).
- 지운 것: 예전 설명 3줄, 상점 `rectangle`, START `rectangle`·hover 색 바꾸기.
- import: `TextureKeys`, `RENDER_SCALE`(`../logic/artScale`) 추가.

### I03. 상점 화면

- Related Files:
  - `app/src/scenes/ShopScene.ts` :: `SHOP_LAYOUT`, `create` — modify

#### Details
- 원본(1191×1320) 측정 → 월드:
  - 제목 칸 (595, 180) → (360, 94)
  - 코인 칸 (595, 281) → y 155. 코인 그림은 원본 x 485 → 월드 293
  - 안내 문구 y 333 → 186
  - 카드
    - 쉴드: x 150–575, y 400–980 → 중심 (219, 402), 257×351
    - 궁극기: x 612–1040 → 중심 500
  - 카드 이름 칸 y 457 → 261
  - 설명 칸 y 698–798 → 중심 437
  - 가격 칸 y 850 → 499. 코인 그림 오른쪽 숫자 중심: 쉴드 x 233, 궁극기 x 515
  - 보유 칸 y 922 → 542
  - 돌아가기 칸 (595, 1072) → (360, 633), x 400–795 → 폭 239
- 새 값:
  ```ts
  export const SHOP_LAYOUT = {
    titleY: 94,
    coinY: 155,
    coinTextX: 312, // left edge, right of the coin drawn at x 293
    hintY: 186,
    cardY: 402,
    cardW: 257,
    cardH: 350,
    cardX: { shield: 219, ult: 500 } as Record<ShopItem, number>,
    nameY: 261,
    descY: 437,
    priceY: 499,
    priceX: { shield: 233, ult: 515 } as Record<ShopItem, number>,
    ownedY: 542,
    messageY: 602,
    backY: 633,
    backW: 239,
  } as const;
  ```
- `create`:
  - 배경 `this.add.image(0, 0, TextureKeys.ScreenShop).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(-1)`.
  - 텍스트(모두 stroke `#1a0608` 3)
    - 제목 `상점` 30px 굵게 `#f3d38b`
    - 코인 `보유 코인  ${n}`. `(coinTextX, coinY)`, origin `(0, 0.5)`, 18px 굵게 `#ffe9a8`. `refresh()`도 같은 형식으로
    - 안내 `카드를 클릭해서 구매 (각 1개까지)` 12px `#c9d1e8`
  - 카드마다
    - 이름 20px 굵게 `#f3d38b` at `nameY`
    - 설명 `def.desc` 14px `#e8ecf8` at `descY`
    - 가격 `${def.price}` 20px 굵게 `#ffe9a8` at `(priceX[item], priceY)`
    - 보유 문구 13px at `ownedY`
    - 클릭 `zone(cardX, cardY, cardW, cardH)`
    - 예전 `rectangle` 카드와 `CARD_COLOR`는 삭제
  - 메시지 `messageY` 16px 굵게.
  - 돌아가기: 텍스트 `← 돌아가기 (ESC)` 17px `#e8ecf8` at `backY`, 클릭은 `zone(360, backY, backW, 44)`. ESC는 그대로.
  - import: `TextureKeys`, `RENDER_SCALE`. `COLORS`가 안 쓰이게 되면 import에서 뺀다(`noUnusedLocals`). 메시지 색에 `COLORS.accent/muted/danger`를 계속 쓰면 그대로 둔다.

### I04. e2e·README

- Related Files:
  - `app/e2e/lib.mjs` :: `start` — modify
  - `app/e2e/shop.mjs` — modify
  - `app/e2e/hof.mjs` — modify(입구 체크 추가)
  - `README.md`(루트) — modify

#### Details
- **lib.mjs `start`**: 이 함수는 모든 스위트가 쓴다. 설명서 단계 때문에 Enter를 두 번 눌러야 한다.
  ```js
  start: async () => {
    await page.keyboard.press('Enter'); // title → how-to guide
    await page.waitForFunction(() => window.__SKY_GAME__.scene.getScene('Title').state === 'guide');
    await page.waitForTimeout(200); // past the guide's 150ms input guard
    await page.keyboard.press('Enter'); // guide → game
    await page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
    ...(이하 기존 그대로)
  ```
- **shop.mjs** 좌표·흐름:
  - 상점 `mouse.click(360, 432)`
  - 쉴드 카드 `(219, 402)`
  - 궁극기 카드 `(500, 402)`
  - START는 `click(360, 526)` → `waitForFunction(... getScene('Title').state === 'guide')` → `sleep(200)` → `click(360, 384)` → Game 대기. 체크 이름은 `'START click opens the guide, a click starts the game'`
  - 구매 체크 뒤(ESC 전)에 추가: `const hofBuys = await t.page.evaluate(() => JSON.parse(localStorage.getItem('skyadventure.hof') ?? '{}').shopBuys);` → `t.check('hall of fame counts shop purchases', hofBuys === 2, hofBuys);`. 이 스위트는 처음에 `localStorage.removeItem('skyadventure.hof')`를 하도록 첫 `evaluate`에 한 줄 추가.
- **hof.mjs** (T05 체크 뒤, `t.finish()` 앞):
  ```js
  // title: the 2nd panel is the hall of fame entrance; Space opens the guide, Space again starts
  await t.page.mouse.click(359, 246);
  await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('HallOfFame'));
  t.check('title 2nd panel opens the hall of fame', true, '');
  await t.page.keyboard.press('Escape');
  await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Title'));
  await t.sleep(150);
  await t.page.screenshot({ path: `${OUT}/title.png` });
  await t.page.keyboard.press('Space');
  await t.sleep(100);
  const g = await t.page.evaluate(() => ({ state: window.__SKY_GAME__.scene.getScene('Title').state, game: window.__SKY_GAME__.scene.isActive('Game') }));
  await t.page.screenshot({ path: `${OUT}/title-guide.png` });
  t.check('Space opens the how-to guide (game not started yet)', g.state === 'guide' && !g.game, g);
  await t.sleep(150);
  await t.page.keyboard.press('Space');
  await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
  t.check('Space on the guide starts the game', true, '');
  ```
- **README**: 시작 화면 설명 부분을 다음 내용으로 바꾼다.
  - 시작 화면에는 명예의 전당 입구·최고 기록·코인·상점·START가 있다.
  - Enter/Space/START를 누르면 조작 설명서가 뜨고, 다시 Enter/Space/클릭하면 게임이 시작된다. 다시 하기는 바로 시작한다.
  - 명예의 전당(이 브라우저 기록): 순위 탭은 상위 7판, 기록 탭은 한 판 최다 피격·체력 아이템·아이템·궁극기·대시와 누적 상점 사용.
  - README에서 기존 시작 화면 설명이 있는 줄을 `grep -n "Enter / Space\|상점" README.md`로 찾아 고친다.

## Acceptance Criteria
- [ ] 시작 화면: 그림의 칸마다 글자가 맞게 들어가고, 두 번째 칸에 "명예의 전당"이 보이며 클릭하면 명예의 전당으로 간다.
- [ ] Enter·Space·START 클릭 → 설명서 창(조작 5줄 + 깜박이는 안내). 설명서에서 Enter·Space·아무 곳 클릭 → 바로 게임. 설명서를 연 그 입력으로는 게임이 시작되지 않는다.
- [ ] 설명서가 떠 있을 때 상점·명예의 전당 자리를 클릭하면 (다른 화면으로 가지 않고) 게임이 시작된다.
- [ ] 게임 오버 → Enter(다시 하기)는 설명서 없이 바로 시작, ESC → 시작 화면(메뉴 상태).
- [ ] 상점: 카드 틀 안에 이름·설명·가격·보유 상태가 들어가고, 카드 클릭 구매·ESC/돌아가기가 그대로 동작한다.

## Validation
- `cd app && npm test && npm run build` — 통과
- `cd app && node e2e/run-all.mjs` — 전부 통과(lib.start가 바뀌었으므로 모든 스위트가 설명서를 거친다)
- 육안: `app/e2e/out/title.png`, `title-guide.png`, `shop.png`, `hof-rank.png`, `hof-records.png`를 `open`으로 띄워 사용자에게 보여 준다. 글자가 칸에서 벗어나면 `TITLE_LAYOUT`/`SHOP_LAYOUT` 값을 2~4px 단위로 조정.

## Commit Message
```text
feat(screens): codex title and shop screens, hall of fame entrance, how-to guide before play

Plan: 2026-12-09-dragon-boss
Phase: P01-dragon-boss
Task: T06-title-shop-guide

- Title and shop draw their text on the new backgrounds; buttons are zones over the art
- The title's 2nd panel opens the hall of fame; the controls moved to a guide that
  Enter / Space / START opens and Enter / Space / click closes into the game
- e2e start() goes through the guide
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
