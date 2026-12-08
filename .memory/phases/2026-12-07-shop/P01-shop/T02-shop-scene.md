# Task: T02 상점 화면 · 타이틀 "상점" 버튼

## Status: done

## Goal
타이틀 화면의 **"상점" 버튼을 클릭**하면 상점 화면이 열린다.
- 보유 코인과 상품 카드 2장(쉴드 50, 궁극기 150)이 보인다.
- 카드를 클릭하면 산다.
- "돌아가기" 클릭 또는 ESC로 타이틀에 돌아간다.

## Decision Summary
- **D01~D03([결정 문서](../../../decisions/2026-12-07-shop.md)).** 구매 규칙은 T01의 `buyItem`만 쓴다. 이 Task는 화면만 만든다.
- 클릭 처리는 기존 진화 카드(`GameScene` 384~387행)와 같은 방식이다: `setInteractive({ useHandCursor: true })` + `on('pointerdown', ...)`.
- 화면은 576×768 좌표 기준이다. e2e 뷰포트도 576×768이라 클릭 좌표가 게임 좌표와 같다.

## Implementation

### I01. 씬 등록
- Related Files:
  - `app/src/config/keys.ts` :: `SceneKeys`; modify — `GameOver: 'GameOver',` 아래에 `Shop: 'Shop',` 추가
  - `app/src/main.ts` :: `scene` 배열; modify
    - `import { ShopScene } from './scenes/ShopScene';` 추가(알파벳 순서상 `PauseScene` 다음)
    - `scene: [BootScene, TitleScene, GameScene, PauseScene, GameOverScene]` → `scene: [BootScene, TitleScene, ShopScene, GameScene, PauseScene, GameOverScene]`

### I02. 상점 화면
- Related Files:
  - `app/src/scenes/ShopScene.ts`; new
#### Details
- ```ts
  import Phaser from 'phaser';
  import { COLORS, FONT_FAMILY, GAME_WIDTH } from '../config/constants';
  import { SceneKeys } from '../config/keys';
  import { loadCoinBank } from '../logic/coinBank';
  import { buyItem, loadInventory, SHOP_ITEMS, type ShopItem } from '../logic/shop';

  /** card centers: shield left, ultimate right */
  export const SHOP_LAYOUT = {
    cardY: 360,
    cardW: 220,
    cardH: 240,
    cardX: { shield: GAME_WIDTH / 2 - 130, ult: GAME_WIDTH / 2 + 130 } as Record<ShopItem, number>,
    backY: 640,
  } as const;

  const CARD_COLOR: Record<ShopItem, number> = { shield: COLORS.shield, ult: 0xb388ff };

  export class ShopScene extends Phaser.Scene {
    private coinText!: Phaser.GameObjects.Text;
    private messageText!: Phaser.GameObjects.Text;
    private ownedTexts = {} as Record<ShopItem, Phaser.GameObjects.Text>;

    constructor() {
      super(SceneKeys.Shop);
    }

    create(): void {
      const cx = GAME_WIDTH / 2;
      const text = (x: number, y: number, value: string, size: number, color: string, bold = false) =>
        this.add
          .text(x, y, value, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center' })
          .setOrigin(0.5);

      text(cx, 100, '상점', 40, COLORS.accent, true);
      this.coinText = text(cx, 160, '', 22, COLORS.accent, true);
      text(cx, 196, '카드를 클릭해서 구매 (각 1개까지)', 15, COLORS.muted);

      for (const item of ['shield', 'ult'] as const) {
        const def = SHOP_ITEMS[item];
        const x = SHOP_LAYOUT.cardX[item];
        const y = SHOP_LAYOUT.cardY;
        this.add
          .rectangle(x, y, SHOP_LAYOUT.cardW, SHOP_LAYOUT.cardH, 0x1a2340, 0.95)
          .setStrokeStyle(2, CARD_COLOR[item], 0.9)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => this.buy(item));
        text(x, y - 80, def.title, 26, COLORS.text, true);
        text(x, y - 15, def.desc, 15, '#cfd8dc');
        text(x, y + 50, `● ${def.price}`, 22, COLORS.accent, true);
        this.ownedTexts[item] = text(x, y + 90, '', 15, COLORS.muted);
      }

      this.messageText = text(cx, 540, '', 18, COLORS.text, true);

      text(cx, SHOP_LAYOUT.backY, '← 돌아가기 (ESC)', 20, COLORS.text)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.scene.start(SceneKeys.Title));
      this.input.keyboard!.once('keydown-ESC', () => this.scene.start(SceneKeys.Title));

      this.refresh();
    }

    private buy(item: ShopItem): void {
      const r = buyItem(item);
      if (r.ok) this.showMessage(`${SHOP_ITEMS[item].title} 구매 완료!`, COLORS.accent);
      else if (r.reason === 'owned') this.showMessage('이미 보유 중입니다 (1개까지)', COLORS.muted);
      else this.showMessage('코인이 부족합니다', COLORS.danger);
      this.refresh();
    }

    private showMessage(message: string, color: string): void {
      this.messageText.setText(message).setColor(color);
    }

    private refresh(): void {
      this.coinText.setText(`보유 코인 ● ${loadCoinBank()}`);
      const inv = loadInventory();
      for (const item of ['shield', 'ult'] as const) {
        const owned = inv[item] >= SHOP_ITEMS[item].max;
        this.ownedTexts[item].setText(owned ? '보유 중' : '미보유').setColor(owned ? COLORS.accent : COLORS.muted);
      }
    }
  }
  ```
  - `ownedTexts`는 씬을 다시 열 때마다 `create`에서 새로 채운다. 클래스 필드 초기값이 남아 있어도 값이 덮어써진다.
  - 카드 설명의 `\n`은 Phaser 텍스트에서 줄바꿈된다(`align: 'center'`로 가운데 정렬).
  - `COLORS.shield`는 숫자(0x4fc3f7)라 `setStrokeStyle`에 그대로 쓴다. 텍스트 색은 문자열 `COLORS.*`를 쓴다.

### I03. 타이틀 버튼
- Related Files:
  - `app/src/scenes/TitleScene.ts` :: `create()`; modify
#### Details
- import에 `import { loadCoinBank } from '../logic/coinBank';`를 추가한다.
- `const best = ...` 블록(최고 기록 문구, y 310) 다음, 키보드 시작 코드 앞에 추가한다.
  ```ts
  text(344, `보유 코인 ● ${loadCoinBank()}`, 16, COLORS.accent);
  // shop: mouse only (keyboard keeps Enter / Space = start)
  const shopBox = this.add.rectangle(cx, 400, 160, 44, 0x1a2340, 0.95).setStrokeStyle(2, 0xffd54f, 0.9).setInteractive({ useHandCursor: true });
  text(400, '상점', 20, COLORS.accent, true);
  shopBox.on('pointerdown', () => {
    if (started) return;
    started = true;
    this.scene.start(SceneKeys.Shop);
  });
  ```
  - `started`는 아래 시작 코드의 `let started = false;`를 같이 쓴다. 그래서 **`let started = false;` 선언을 이 블록 위로 옮긴다**(`const kb = ...` 줄과 함께 옮겨도 된다). 상점 클릭과 Enter가 동시에 들어와 두 화면이 겹쳐 시작되는 것을 막는다.
  - 상점 글자(`text(400, ...)`)는 상자 위에 그려지므로 상자보다 나중에 만든다. 글자는 클릭을 받지 않아도 된다. 클릭은 아래 상자가 받는다(Phaser는 interactive 객체만 입력을 받는다).

### I04. e2e
- Related Files:
  - `app/e2e/shop.mjs`; new
  - `app/e2e/run-all.mjs` :: `suites` 배열; modify — 맨 끝에 `'shop'` 추가
#### Details
- `shop.mjs`(T03이 이어서 체크를 덧붙인다):
  ```js
  // Shop: title button → shop scene, buy shield (50) and ultimate (150), max one each, coin checks, back to title.
  import { open, OUT } from './lib.mjs';
  const t = await open();
  const ls = () => t.page.evaluate(() => ({ coins: localStorage.getItem('skyadventure.coins'), shop: JSON.parse(localStorage.getItem('skyadventure.shop') ?? 'null') }));
  const active = (key) => t.page.evaluate((k) => window.__SKY_GAME__.scene.isActive(k), key);

  // 200 coins, empty inventory, redraw the title so it shows them
  await t.page.evaluate(() => {
    localStorage.setItem('skyadventure.coins', '200');
    localStorage.removeItem('skyadventure.shop');
    window.__SKY_GAME__.scene.getScene('Title').scene.restart();
  });
  await t.sleep(300);
  await t.page.mouse.click(288, 400); // 상점 button
  await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Shop'));
  await t.sleep(200);
  await t.page.screenshot({ path: `${OUT}/shop.png` });
  t.check('title button opens the shop', await active('Shop'), '');

  await t.page.mouse.click(158, 360); // shield card
  await t.sleep(100);
  const s1 = await ls();
  t.check('buy shield: 200 → 150, shield 1', s1.coins === '150' && s1.shop?.shield === 1 && s1.shop?.ult === 0, s1);
  await t.page.mouse.click(158, 360); // again: already held
  await t.sleep(100);
  const s2 = await ls();
  const msg2 = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Shop').messageText.text);
  t.check('second shield refused (max 1), coins kept', s2.coins === '150' && s2.shop.shield === 1 && msg2.includes('이미'), { s2, msg2 });
  await t.page.mouse.click(418, 360); // ultimate card
  await t.sleep(100);
  const s3 = await ls();
  t.check('buy ultimate: 150 → 0, ult 1', s3.coins === '0' && s3.shop.ult === 1, s3);
  // not enough coins: clear the ult, try again with 0 coins
  await t.page.evaluate(() => localStorage.setItem('skyadventure.shop', JSON.stringify({ shield: 1, ult: 0 })));
  await t.page.mouse.click(418, 360);
  await t.sleep(100);
  const s4 = await ls();
  const msg4 = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Shop').messageText.text);
  t.check('short of coins: refused, nothing changes', s4.coins === '0' && s4.shop.ult === 0 && msg4.includes('부족'), { s4, msg4 });

  await t.page.keyboard.press('Escape');
  await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Title'));
  t.check('ESC returns to the title', await active('Title'), '');
  // (T03 appends the in-game checks here)
  await t.finish();
  ```
  - `t.finish()`가 `no page errors`를 확인한다.
  - `lib.mjs`의 `open()`은 매번 새 브라우저(빈 localStorage)라 다른 스위트에 영향이 없다.
  - `messageText`는 TS에서 `private`지만 런타임에서는 읽을 수 있다(다른 e2e도 `s.diff` 등을 같은 방식으로 읽는다).

## Acceptance Criteria
- [ ] 타이틀의 "상점" 버튼(마우스 클릭)으로 상점이 열리고, 타이틀에 보유 코인이 보인다.
- [ ] 카드 클릭으로 구매한다: 성공·보유 중·코인 부족 메시지가 나오고, 보유 코인과 "보유 중/미보유" 표시가 바로 갱신된다.
- [ ] "돌아가기" 클릭 또는 ESC로 타이틀에 돌아간다. 타이틀의 Enter/Space 시작은 그대로다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs shop ultimate` — PASS. `app/e2e/out/shop.png`로 상점 화면을 눈으로 확인한다(카드 2장이 겹치지 않고 글자가 카드 안에 들어오는지).

## Commit Message
```text
feat(shop): shop screen opened from a title button

Plan: 2026-12-07-shop
Phase: P01-shop
Task: T02-shop-scene

- ShopScene: coin balance, shield (50) and ultimate (150) cards bought by click, back by click or ESC
- title shows the coin balance and a clickable shop button; e2e shop suite
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 6b6b416
