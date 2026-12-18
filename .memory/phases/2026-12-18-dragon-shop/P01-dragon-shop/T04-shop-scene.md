# Task: T04 새 상점 화면 (ShopScene)

## Status: pending

## Goal
시작 화면에서 상점에 들어가면 레퍼런스 스타일의 새 상점이 열린다.
- 상단: 돌아가기 버튼, "상점" 제목판, 보유 코인.
- 왼쪽: 마법 단상 위에 장착한 용(고른 단계)이 위아래로 떠 있다. 그 아래에 단계 버튼 Ⅰ·Ⅱ·Ⅲ과 이름판(이름·설명·진화 진행)이 있다.
- 오른쪽 패널, [용 소환] 탭: 6종 3×2 카드(미해금은 어두운 실루엣 + 자물쇠), "해금 N / 6", 소환 버튼(500코인).
- 오른쪽 패널, [전투 아이템] 탭: 쉴드·궁극기 카드(그림·설명·가격·보유 수·구매).
- 소환은 이 Task에서는 결과를 알림(토스트)으로만 보여 준다. 알 깨기 창은 T05에서 붙인다.

## Decision Summary
- [D01~D04, D06, D08, D09](../../../decisions/2026-12-18-dragon-shop.md). DOM 없이 Graphics(테두리·보석·버튼·자물쇠), Image(배경·초상화·아이콘), Text, Container(탭 내용), Tween(떠 있기·토스트)으로만 만든다.
- 저장은 기존 함수만 쓴다: 코인 `loadCoinBank`, 아이템 `buyItem`/`loadInventory`, 스킨 `loadSkins`/`equipSkin`, 소환 `pullGacha`, 기록 `recordShopBuy`.
- 다른 Scene은 손대지 않는다. ShopScene만 교체하고 `TextureKeys`에 키만 더한다.

## Implementation

### I01. 텍스처 키 (`app/src/config/keys.ts`)
- `TextureKeys`의 `ScreenShop` 아래에 추가:
  ```ts
  ShopEgg: 'shop-egg',
  ShopShield: 'shop-shield',
  ShopUlt: 'shop-ult',
  ShopGlow: 'shop-glow', // soft round dot made in ShopScene (summon particles, T05)
  ```
- 파일 끝에 추가:
  ```ts
  /** shop portrait of a dragon at a stage (app/public/assets/skins/<skin>/shop-<stage>.png, loaded by ShopScene) */
  export const dragonPortraitKey = (skin: string, stage: number): string => `shop-dragon-${skin}-${stage}`;
  ```

### I02. 그리기 도우미 (`app/src/ui/shopArt.ts`, new)

- Related Files: `app/src/ui/shopArt.ts` :: `SHOP_ART`, `gradientBox`, `goldFrame`, `gem`, `goldButton`, `coinIcon`, `lockIcon`, `checkBadge` — new

```ts
import Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;

/** reference palette (reference/sky_adventure_shop_source/shop.template.html :root and classes) */
export const SHOP_ART = {
  gold: 0xf6c66c, goldHi: 0xfff2bd, goldMid: 0xa77537, goldDark: 0x53341e, outline: 0x2a170c,
  gemRed: 0xe0384f, gemDark: 0x6b071e, gemHi: 0xffc2c9,
  crimsonTop: 0x691b34, crimsonBottom: 0x2a1022,
  panelTop: 0x152141, panelBottom: 0x090e22,
  plateTop: 0x193354, plateBottom: 0x0b142a,
  cardTop: 0x34405c, cardBottom: 0x10182e, cardBorder: 0x8b7049,
  lockedTop: 0x343d51, lockedBottom: 0x0d1427, lockedBorder: 0x746249,
  selectedTop: 0x655436, selectedBottom: 0x141d33, selectedBorder: 0xffda80,
  hoverBorder: 0xe6bf7d,
  tabOnTop: 0x80253c, tabOnBottom: 0x46152b, tabOnBorder: 0xf8d18c,
  tabOffTop: 0x303c56, tabOffBottom: 0x161e34, tabOffBorder: 0x947042,
  buttonTop: 0xffe27a, buttonBottom: 0xd48a29, buttonHoverTop: 0xfff1a9, buttonEdge: 0xffebac, buttonInner: 0xbb791d, buttonShadow: 0x6e3d19,
  greyTop: 0x6b7080, greyBottom: 0x3a3e4a, greyEdge: 0x9aa0ad,
  itemTop: 0x27405a, itemBottom: 0x11182d, itemBorder: 0xce9f59,
  divider: 0xb1854d,
} as const;

/** top-to-bottom gradient in a rounded box (WebGL Graphics only shades rects: the rounded ends are solid) */
export function gradientBox(g: G, cx: number, cy: number, w: number, h: number, top: number, bottom: number, alpha = 1, r = 8): void {
  const x = cx - w / 2;
  const y = cy - h / 2;
  g.fillStyle(top, alpha).fillRoundedRect(x, y, w, Math.min(h, r * 2 + 1), { tl: r, tr: r, bl: 0, br: 0 });
  g.fillStyle(bottom, alpha).fillRoundedRect(x, y + h - Math.min(h, r * 2 + 1), w, Math.min(h, r * 2 + 1), { tl: 0, tr: 0, bl: r, br: r });
  g.fillGradientStyle(top, top, bottom, bottom, alpha).fillRect(x, y + r, w, h - 2 * r);
}

/** reference .goldframe: dark outline, gold line, dark-gold inner line, bronze hairline */
export function goldFrame(g: G, cx: number, cy: number, w: number, h: number, r = 8, gold: number = SHOP_ART.gold, width = 2): void {
  const x = cx - w / 2;
  const y = cy - h / 2;
  g.lineStyle(width + 3, SHOP_ART.outline, 1).strokeRoundedRect(x, y, w, h, r);
  g.lineStyle(width, gold, 1).strokeRoundedRect(x, y, w, h, r);
  g.lineStyle(2, SHOP_ART.goldDark, 1).strokeRoundedRect(x + 3, y + 3, w - 6, h - 6, Math.max(r - 3, 2));
  g.lineStyle(1, SHOP_ART.goldMid, 1).strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, Math.max(r - 5, 2));
}

/** red gem in a gold diamond (reference .goldframe:before) */
export function gem(g: G, x: number, y: number, size: number): void {
  const d = (s: number) => [new Phaser.Math.Vector2(x, y - s), new Phaser.Math.Vector2(x + s, y), new Phaser.Math.Vector2(x, y + s), new Phaser.Math.Vector2(x - s, y)];
  g.fillStyle(SHOP_ART.outline, 1).fillPoints(d(size + 4), true);
  g.fillStyle(SHOP_ART.gold, 1).fillPoints(d(size + 2), true);
  g.fillStyle(SHOP_ART.gemDark, 1).fillPoints(d(size), true);
  g.fillStyle(SHOP_ART.gemRed, 1).fillTriangle(x - size, y, x, y - size, x + size, y);
  g.fillStyle(SHOP_ART.gemHi, 0.9).fillTriangle(x - size * 0.45, y - size * 0.1, x, y - size * 0.6, x + size * 0.1, y - size * 0.2);
}

/** reference .primary: gold gradient, light edge, bronze inner line, shadow under; grey when off */
export function goldButton(g: G, cx: number, cy: number, w: number, h: number, on: boolean, hover = false): void {
  const top = on ? (hover ? SHOP_ART.buttonHoverTop : SHOP_ART.buttonTop) : SHOP_ART.greyTop;
  const bottom = on ? SHOP_ART.buttonBottom : SHOP_ART.greyBottom;
  g.fillStyle(SHOP_ART.buttonShadow, on ? 1 : 0.6).fillRoundedRect(cx - w / 2, cy - h / 2 + 3, w, h, 7);
  gradientBox(g, cx, cy, w, h, top, bottom, 1, 7);
  g.lineStyle(2, on ? SHOP_ART.buttonEdge : SHOP_ART.greyEdge, 1).strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 7);
  g.lineStyle(2, on ? SHOP_ART.buttonInner : SHOP_ART.greyBottom, 1).strokeRoundedRect(cx - w / 2 + 3, cy - h / 2 + 3, w - 6, h - 6, 5);
}

export function coinIcon(g: G, x: number, y: number, r: number): void {
  g.fillStyle(0x7a4510, 1).fillCircle(x, y + 1, r);
  g.fillStyle(0xc77c20, 1).fillCircle(x, y, r);
  g.fillStyle(0xffc84d, 1).fillCircle(x, y, r * 0.78);
  g.fillStyle(0xfff4a1, 1).fillCircle(x - r * 0.28, y - r * 0.3, r * 0.3);
  g.lineStyle(1, 0xfff0ab, 1).strokeCircle(x, y, r);
}

/** padlock over a locked card (reference .lock) */
export function lockIcon(g: G, x: number, y: number): void {
  g.lineStyle(5, 0x1b2030, 1).beginPath().arc(x, y - 6, 6, Math.PI, 0).strokePath();
  g.lineStyle(3, 0xc5cddd, 1).beginPath().arc(x, y - 6, 6, Math.PI, 0).strokePath();
  g.fillStyle(0x1b2030, 1).fillRoundedRect(x - 12, y - 6, 24, 19, 4);
  gradientBox(g, x, y + 3.5, 22, 17, 0xd5dbe7, 0x818d9f, 1, 3);
  g.fillStyle(0x3b465d, 1).fillCircle(x, y + 1, 2.5).fillRect(x - 1, y + 1, 2, 6);
}

/** gold check in a dark circle (reference .check-mark) */
export function checkBadge(g: G, x: number, y: number): void {
  g.fillStyle(0x3d2818, 1).fillCircle(x, y, 9);
  g.lineStyle(1, 0xcd9b48, 1).strokeCircle(x, y, 9);
  g.lineStyle(2, 0xffe49a, 1).beginPath().moveTo(x - 4, y).lineTo(x - 1, y + 3).lineTo(x + 4, y - 3).strokePath();
}
```

### I03. `app/src/scenes/ShopScene.ts` (전체 교체)

- Related Files:
  - `app/src/scenes/ShopScene.ts` :: `ShopTab`, `SHOP_LAYOUT`, `ShopScene` — modify (전체 교체)
  - `app/src/config/dragons.ts` :: `DRAGON_INFO`, `STAGE_LABEL` — read-only (T02)
  - `app/src/logic/skins.ts`, `app/src/logic/gacha.ts`, `app/src/logic/shop.ts`, `app/src/logic/coinBank.ts`, `app/src/logic/hallOfFame.ts` — read-only
  - `app/src/scenes/hover.ts` — 더 이상 import하지 않는다(다른 Scene이 계속 씀, 건드리지 않음)

#### Details — 배치 상수 (world 좌표, 720×768)
```ts
export type ShopTab = 'dragons' | 'items';

/** world layout over screens/shop.jpg (reference background, platform top centre at (220, 485)); boxes are centre x/y + size */
export const SHOP_LAYOUT = {
  title: { x: 360, y: 48, w: 180, h: 52 },
  back: { x: 84, y: 48, w: 136, h: 36 },
  wallet: { x: 606, y: 48, w: 196, h: 40 },
  stage: { x: 216, footY: 484, maxW: 280, maxH: 260, bobPx: 6, bobMs: 1700, glow: { y: 480, w: 210, h: 48 } },
  stageButtons: { y: 600, xs: { 1: 160, 2: 216, 3: 272 } as Record<DragonStage, number>, w: 48, h: 30 },
  nameplate: { x: 196, y: 688, w: 340, h: 108, tagY: 650, nameY: 676, descY: 702, evoY: 724 },
  panel: { x: 543, y: 427, w: 326, h: 650 },
  tabs: { y: 140, w: 150, h: 40, xs: { dragons: 465, items: 621 } as Record<ShopTab, number> },
  dividerY: 168,
  heading: { y: 190, x: 394, countX: 692 },
  grid: { xs: [435, 543, 651], ys: [300, 478], w: 100, h: 170, artY: -22, artW: 92, artH: 104, nameY: 50, statusY: 68 },
  summon: { dividerY: 578, noteY: 600, button: { x: 543, y: 650, w: 296, h: 50 } },
  items: {
    xs: { shield: 463, ult: 623 } as Record<ShopItem, number>, y: 410, w: 150, h: 360,
    titleY: -150, artY: -72, artSize: 120, descY: 20, stockY: 70, buyY: 128, buyW: 132, buyH: 40, footerY: 620,
  },
  toast: { x: 360, y: 726, h: 40, padX: 22, showMs: 2600 },
} as const;
```
- 카드 순서는 `SKIN_IDS` 그대로: 위 줄 violet·jade·ice, 아래 줄 ember·pearl·obsidian. 카드 i의 중심은 `(grid.xs[i % 3], grid.ys[Math.floor(i / 3)])`.

#### Details — 클래스 뼈대
```ts
import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { FONT_FAMILY } from '../config/constants';
import { dragonPortraitKey, SceneKeys, TextureKeys } from '../config/keys';
import { DRAGON_INFO, STAGE_LABEL } from '../config/dragons';
import { RENDER_SCALE } from '../logic/artScale';
import { loadCoinBank } from '../logic/coinBank';
import { GACHA, pullGacha, type GachaResult } from '../logic/gacha';
import { recordShopBuy } from '../logic/hallOfFame';
import { buyItem, loadInventory, SHOP_ITEMS, type ShopItem } from '../logic/shop';
import {
  DRAGON_STAGES, equipSkin, isSkinOwned, loadSkins, maxStage, nextStage, SKIN_IDS, skinCopies, STAGE_COPIES,
  type DragonStage, type SkinId, type SkinState,
} from '../logic/skins';
import { checkBadge, coinIcon, gem, goldButton, goldFrame, gradientBox, lockIcon, SHOP_ART } from '../ui/shopArt';

const fmt = (n: number) => n.toLocaleString('ko-KR');
const ITEMS: readonly ShopItem[] = ['shield', 'ult'];
const ITEM_ICON: Record<ShopItem, string> = { shield: TextureKeys.ShopShield, ult: TextureKeys.ShopUlt };

interface DragonCard { skin: SkinId; x: number; y: number; box: Phaser.GameObjects.Graphics; art: Phaser.GameObjects.Image; marks: Phaser.GameObjects.Graphics; name: Phaser.GameObjects.Text; status: Phaser.GameObjects.Text; hover: boolean }

export class ShopScene extends Phaser.Scene {
  tab: ShopTab = 'dragons';
  /** a summon is running: every input is ignored (T05 keeps it on for the whole egg animation) */
  busy = false;
  /** e2e replaces it to force a prize */
  rand: () => number = Math.random;
  lastPull: GachaResult | null = null;
  stageImage!: Phaser.GameObjects.Image;
  toastText!: Phaser.GameObjects.Text;
  coinText!: Phaser.GameObjects.Text;
  countText!: Phaser.GameObjects.Text;
  nameText!: Phaser.GameObjects.Text;
  itemStock = {} as Record<ShopItem, Phaser.GameObjects.Text>;
  private skins!: SkinState;
  private descText!: Phaser.GameObjects.Text;
  private evoText!: Phaser.GameObjects.Text;
  private stageButtons = {} as Record<DragonStage, { g: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text }>;
  private tabArt = {} as Record<ShopTab, { g: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text }>;
  private panels = {} as Record<ShopTab, Phaser.GameObjects.Container>;
  /** zones inside each tab: switched off with their tab (hidden containers can still take clicks) */
  private tabZones = { dragons: [], items: [] } as Record<ShopTab, Phaser.GameObjects.Zone[]>;
  private cards: DragonCard[] = [];
  private summonG!: Phaser.GameObjects.Graphics;
  private summonLabel!: Phaser.GameObjects.Text;
  private summonNote!: Phaser.GameObjects.Text;
  private summonHover = false;
  private itemButtons = {} as Record<ShopItem, { g: Phaser.GameObjects.Graphics; hover: boolean }>;
  private toastBox!: Phaser.GameObjects.Container;
  private toastBg!: Phaser.GameObjects.Graphics;
  private toastTimer?: Phaser.Time.TimerEvent;

  constructor() { super(SceneKeys.Shop); }

  preload(): void { /* I04 */ }
  create(): void { /* I05 */ }
  // build*, refresh, showTab, equip, chooseStage, summon, describePull, buy, toast, label, zone, portraitKey, fitImage, cardsInfo
}
```

### I04. 불러오기 (`preload`)
```ts
preload(): void {
  for (const skin of SKIN_IDS) {
    for (const stage of DRAGON_STAGES) {
      const key = dragonPortraitKey(skin, stage);
      if (!this.textures.exists(key)) this.load.image(key, `assets/skins/${skin}/shop-${stage}.png`);
    }
  }
  const icons: [string, string][] = [[TextureKeys.ShopEgg, 'egg.png'], [TextureKeys.ShopShield, 'shield.png'], [TextureKeys.ShopUlt, 'ult.png']];
  for (const [key, file] of icons) if (!this.textures.exists(key)) this.load.image(key, `assets/shop/${file}`);
}

/** a portrait that failed to load falls back to stage I, then to the flight sprite */
private portraitKey(skin: SkinId, stage: DragonStage): string {
  const key = dragonPortraitKey(skin, stage);
  if (this.textures.exists(key)) return key;
  const first = dragonPortraitKey(skin, 1);
  return this.textures.exists(first) ? first : TextureKeys.Player;
}

/** scales `img` to fit w x h world px (textures are in canvas px; the camera zoom is already the 2x) */
private fitImage(img: Phaser.GameObjects.Image, w: number, h: number): void {
  const f = img.frame;
  img.setScale(Math.min(w / f.width, h / f.height));
}
```

### I05. `create()`와 공통 도우미
```ts
create(): void {
  useHdCamera(this);
  // a new visit: the last visit's objects are destroyed
  this.busy = false;
  this.lastPull = null;
  this.cards = [];
  this.tabZones = { dragons: [], items: [] };
  this.stageButtons = {} as typeof this.stageButtons;
  this.tabArt = {} as typeof this.tabArt;
  this.itemButtons = {} as typeof this.itemButtons;
  this.itemStock = {} as typeof this.itemStock;
  this.skins = loadSkins();
  this.add.image(0, 0, TextureKeys.ScreenShop).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(-1);
  this.buildTopBar();
  this.buildStage();
  this.buildPanel();
  this.buildDragonTab();
  this.buildItemTab();
  this.buildToast();
  this.input.keyboard!.on('keydown-ESC', () => { if (!this.busy) this.scene.start(SceneKeys.Title); });
  this.showTab('dragons');
  this.refresh();
}

private label(x: number, y: number, value: string, size: number, color: string, bold = false): Phaser.GameObjects.Text {
  return this.add.text(x, y, value, {
    fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center',
    stroke: '#0a0612', strokeThickness: 3,
  }).setOrigin(0.5);
}

/** clickable box; clicks are ignored while busy */
private zone(x: number, y: number, w: number, h: number, onClick: () => void, onHover?: (on: boolean) => void): Phaser.GameObjects.Zone {
  const z = this.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
  z.on('pointerdown', () => { if (!this.busy) onClick(); });
  if (onHover) {
    z.on('pointerover', () => onHover(true));
    z.on('pointerout', () => onHover(false));
  }
  return z;
}
```

### I06. 상단 바 (`buildTopBar`)
- 제목판: `gradientBox(title, crimsonTop→crimsonBottom, r 9)` + `goldFrame(r 9)` + 양옆 `gem(x ± w/2, y, 7)`. 글자 '상점' 30px bold `#fff0bb`.
- 지갑: `gradientBox(wallet, 0x283550→0x0b1529, r 7)`, `lineStyle(1.5, 0xc49c58).strokeRoundedRect`. `coinIcon(왼쪽 끝 + 20, y, 9)`. '보유 코인' 13px `#e9dcc0`는 왼쪽 끝 + 36에 origin (0, 0.5). `this.coinText`는 오른쪽 끝 − 14에 origin (1, 0.5), 18px bold `#fff0c1`.
- 돌아가기: 별도 Graphics로 `gradientBox(back, tabOffTop→tabOffBottom, r 6)` + `goldFrame(r 6, gold, 1.5)`. 글자 '← 돌아가기' 15px `#f8dfad`. `zone(back…)`을 누르면 `this.scene.start(SceneKeys.Title)`. 올리면 Graphics를 다시 그리며 위쪽 색을 `0x46557a`로.

### I07. 단상·이름판 (`buildStage`)
- 빛: `this.add.ellipse(S.x, S.glow.y, S.glow.w, S.glow.h, 0x9fe8ff, 0.22).setBlendMode(Phaser.BlendModes.ADD)`. 같은 자리에서 alpha 0.12↔0.3 yoyo tween(1400ms, repeat −1).
- `this.stageImage = this.add.image(S.x, S.footY, this.portraitKey('violet', 1)).setOrigin(0.5, 1)`.
- Idle 애니메이션: `this.tweens.add({ targets: this.stageImage, y: S.footY - S.bobPx, duration: S.bobMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })`.
- 단계 버튼 3개(`stageButtons.xs[stage]`, y 600, 48×30). Graphics와 라벨 `STAGE_LABEL[stage]`(16px bold). `zone`을 누르면 `this.chooseStage(stage)`. 모양은 `refresh`에서 그린다:
  - 고른 단계: `tabOn` 색 + `tabOnBorder` 2px.
  - 열린 단계: `tabOff` 색 + `cardBorder` 1.5px.
  - 잠긴 단계: `greyBottom` 단색 + `lockedBorder`, 라벨 `#7d8496`.
- 이름판 `(196, 688, 340×108)`:
  - 바탕: `gradientBox(plateTop→plateBottom, alpha 0.95, r 9)`, `goldFrame(r 9)`, 양옆 `gem(…, 6)`.
  - 글자 4줄:
    - `'✓ 현재 선택된 용'` 12px `#a5d8a0`(tagY)
    - `this.nameText` 24px bold `#fef3cf`(nameY)
    - `this.descText` 13px `#d6d6de`(descY)
    - `this.evoText` 12px `#ffe59c`(evoY)

### I08. 오른쪽 패널·탭 (`buildPanel`, `showTab`)
- 패널: `gradientBox(panel, panelTop→panelBottom, alpha 0.96, r 12)`, `goldFrame(r 12)`. 위 가운데 `gem(543, 102, 8)`.
- 탭 2개(`tabs.xs`, y 140, 150×40). 라벨은 `'✦ 용 소환'`, `'◆ 전투 아이템'`(16px bold). 누르면 `showTab(tab)`. 그리기(`drawTab`):
  - 선택된 탭: `tabOnTop→tabOnBottom` + `tabOnBorder` 2px, 글자 `#fff0bb`.
  - 아닌 탭: `tabOff` + `tabOffBorder` 1px, 글자 `#cbd0e0`.
- 구분선: `lineStyle(1, SHOP_ART.divider, 0.35).lineBetween(394, 168, 692, 168)`.
- `this.panels.dragons = this.add.container(0, 0)`, `this.panels.items = this.add.container(0, 0)`. 각 탭의 GameObject는 해당 container에 넣고, zone은 `this.tabZones[tab]`에도 넣는다.
- `showTab(tab)`:
  ```ts
  private showTab(tab: ShopTab): void {
    this.tab = tab;
    for (const t of ['dragons', 'items'] as const) {
      this.panels[t].setVisible(t === tab);
      for (const z of this.tabZones[t]) { if (z.input) z.input.enabled = t === tab; }
      this.drawTab(t);
    }
  }
  ```

### I09. 용 소환 탭 (`buildDragonTab`)
- 제목 `'보유 용'`: 17px bold `#f8dd9e`, origin (0, 0.5), 위치 (394, 190).
- `this.countText`: 13px `#dcd7b9`, origin (1, 0.5), 위치 (692, 190). 문구는 `해금 ${n} / 6`.
- 카드 6장. 카드 하나마다:
  - `box` Graphics: 바탕과 테두리.
  - `art` Image: 위치 `(x, y + artY)`, `fitImage(artW, artH)`.
  - `marks` Graphics: 자물쇠·체크 배지.
  - `name` Text: 13px bold, `y + nameY`.
  - `status` Text: 11px, `y + statusY`.
  - zone: 카드 크기. 누르면 `this.equip(skin)`. 올리면 `card.hover = on; this.drawCard(card)`.
- `drawCard(card)`(refresh에서도 부름):
  - 상태는 `owned = isSkinOwned`, `selected = this.skins.equipped === skin`, `stage = this.skins.stage[skin]`.
  - 바탕(r 7):
    - 잠김: `gradientBox(lockedTop→lockedBottom)` + `lockedBorder` 1.5px.
    - 선택: `selectedTop→selectedBottom` + `selectedBorder` 2px, 바깥에 `lineStyle(6, 0xffc256, 0.18)` 한 겹 더.
    - 보유: `cardTop→cardBottom` + `cardBorder` 1.5px.
    - 마우스를 올리면 테두리 색을 `hoverBorder`로.
  - 그림: `art.setTexture(this.portraitKey(skin, owned ? stage : 1))` 뒤 `fitImage`.
    - 잠김: `art.setTint(0x2b2f3d).setAlpha(0.96)` → 어두운 실루엣. `lockIcon(marks, x, y + artY + 6)`.
    - 보유: `art.clearTint().setAlpha(1)`. 선택이면 `checkBadge(marks, x + w/2 − 13, y − h/2 + 13)`.
  - 이름: `DRAGON_INFO[skin].name`. 색은 잠김 `#bdc2d1`, 그 밖 `#fff0ce`.
  - 상태 글자:
    - 선택: `선택 중 · ${STAGE_LABEL[stage]}` (`#ffe2a0`)
    - 보유: `보유 ${skinCopies}마리 · ${STAGE_LABEL[maxStage]}` (`#97d3a3`)
    - 잠김: `'미해금'` (`#a5adc6`)
- 소환 상자:
  - 구분선: y 578, 패널 폭 안쪽.
  - `this.summonNote`: 12px `#bfc8df`, y 600.
  - 버튼 Graphics `this.summonG`: (543, 650, 296×50).
  - `this.summonLabel`: 18px bold `#30170b`, x 513. 문구는 `'✦ 용 소환하기'`.
  - 가격 표시: 버튼 안 오른쪽에 세로 구분선 `lineStyle(1, 0x975b29, 0.4)`, `coinIcon(x 618, 650, 8)`, 글자 `GACHA.price`(18px bold `#30170b`, x 642).
  - zone: 누르면 `this.summon()`. 올리면 `summonHover`를 갱신하고 `drawSummon()`.
- `drawSummon()`: `goldButton(summonG, …, on = loadCoinBank() >= GACHA.price && !this.busy, hover)`.
  - 쪽지: 코인이 충분하면 `꽝 30% · 쉴드 35% · 궁극기 20% · 용 15%`(GACHA.weights에서 만든다), 아니면 `'소환에 필요한 코인이 부족합니다.'`.
  - `busy`일 때 라벨은 `'소환 중…'`.
  - 버튼이 회색이어도 누를 수 있다(누르면 부족 알림).

### I10. 전투 아이템 탭 (`buildItemTab`)
- 제목 `'전투 보조 아이템'`(394, 190, 17px bold, origin 0/0.5).
- 아이템마다 카드 (xs[item], 410, 150×360):
  - 바탕: `gradientBox(itemTop→itemBottom, r 8)` + `lineStyle(1.5, itemBorder)` + 안쪽 `lineStyle(2, 0x4b3320)`.
  - 제목: `SHOP_ITEMS[item].title`(20px bold `#ffe4ab`, y + titleY).
  - 그림: `ITEM_ICON[item]`(y + artY, `fitImage(artSize, artSize)`). 0.9↔1.0 scale tween(1600ms yoyo)으로 살짝 숨쉬게.
  - 설명: `SHOP_ITEMS[item].desc`(12px `#d5dbed`, lineSpacing 4, y + descY).
  - 보유 수: `this.itemStock[item]`(13px `#fff0bd`, y + stockY) + 뒤에 어두운 둥근 상자(0x000000 alpha 0.4, 테두리 0xa1844c alpha 0.5, 100×24).
  - 구매 버튼: Graphics (y + buyY, 132×40) + 라벨 `'구매'`(16px bold `#30170b`, x − 26) + `coinIcon(x + 14, …, 7)` + 가격(16px bold, x + 38). zone을 누르면 `this.buy(item)`. 올리면 hover를 다시 그린다.
- 아래 쪽지: `'구매한 아이템은 보관되고, 판을 시작할 때 쓸지 고릅니다.'`(12px `#b9c4dd`, 543, 620).
- `buy(item)`:
  ```ts
  private buy(item: ShopItem): void {
    const r = buyItem(item);
    if (r.ok) { recordShopBuy(); this.toast(`${SHOP_ITEMS[item].title} 1개 구매 완료`); }
    else this.toast('보유 코인이 부족합니다.');
    this.refresh();
  }
  ```

### I11. 장착·단계·소환·알림
```ts
private equip(skin: SkinId): void {
  if (!isSkinOwned(this.skins, skin)) { this.toast('아직 해금하지 않은 용입니다. 용 소환으로 만나세요!'); return; }
  equipSkin({ skin });
  this.skins = loadSkins();
  this.refresh();
  this.toast(`${DRAGON_INFO[skin].name} 선택 완료`);
}

private chooseStage(stage: DragonStage): void {
  const skin = this.skins.equipped;
  if (stage > maxStage(this.skins, skin)) {
    this.toast(`${STAGE_LABEL[stage]}단계는 같은 용 ${STAGE_COPIES[stage]}마리가 필요합니다 (보유 ${skinCopies(this.skins, skin)}마리)`);
    return;
  }
  equipSkin({ skin, stage });
  this.skins = loadSkins();
  this.refresh();
  this.toast(`${DRAGON_INFO[skin].name} ${STAGE_LABEL[stage]}단계 선택`);
}

/** T04: pays and shows the prize as a toast (T05 replaces the toast with the egg window) */
private summon(): void {
  const r = pullGacha(this.rand);
  this.lastPull = r;
  if (!r.ok) { this.toast('소환에 필요한 코인이 부족합니다.'); return; }
  recordShopBuy();
  this.skins = loadSkins();
  this.refresh();
  this.toast(this.describePull(r));
}

/** one line for the result (toast in T04, the reveal window text in T05) */
describePull(r: Extract<GachaResult, { ok: true }>): string {
  const p = r.prize;
  if (p.kind === 'miss') return '꽝! 알이 비어 있었습니다';
  if (p.kind === 'shield') return '쉴드 1개 획득! 보관함에 추가되었습니다';
  if (p.kind === 'ult') return '궁극기 1개 획득! 보관함에 추가되었습니다';
  const name = DRAGON_INFO[p.skin].name;
  const d = r.dragon!;
  if (d.isNew) return `새로운 용 해금! ${name}`;
  if (d.evolved) return `${name} ${STAGE_LABEL[d.stage]}단계 진화! (보유 ${d.copies}마리)`;
  const next = nextStage(this.skins, p.skin);
  return next ? `${name} +1 (보유 ${d.copies}마리 · ${STAGE_LABEL[next.stage]}단계까지 ${next.copies - d.copies}마리)` : `${name} +1 (보유 ${d.copies}마리)`;
}
```
- `toast(message)`:
  - `toastText.setText`, 그다음 `toastBg`를 글자 폭 + 2·padX로 다시 그린다(0x172344 alpha 0.96, 테두리 0xc5a267, r 9).
  - 등장: `toastBox`를 alpha 0, y + 10에서 180ms tween으로 alpha 1, y로.
  - `toastTimer?.remove()` 뒤 `showMs` 지나면 200ms 동안 alpha 0.
  - `toastBox`의 depth는 50.
- `refresh()`:
  - `this.skins = loadSkins()`, `coinText = fmt(loadCoinBank())`, `countText = 해금 ${owned 수} / 6`.
  - 장착 용: `stageImage.setTexture(this.portraitKey(eq, stage))` 뒤 `fitImage(maxW, maxH)`.
  - 이름판: 이름·설명. `evoText`는 next가 있으면 `진화 ${copies} / ${next.copies}마리 → ${STAGE_LABEL[next.stage]}단계`, 없으면 `최종 Ⅲ단계 · 보유 ${copies}마리`.
  - 다시 그리기: 단계 버튼 3개, `drawCard` 6장, `drawSummon()`.
  - 아이템: `itemStock[item] = 보유 ${n}개`. 구매 버튼은 `goldButton(on = coins >= price, hover)`.
- e2e용:
  ```ts
  /** e2e: what each card shows */
  cardsInfo(): { skin: SkinId; owned: boolean; selected: boolean; stage: DragonStage; copies: number; status: string; tint: boolean }[] {
    return this.cards.map((c) => ({
      skin: c.skin, owned: isSkinOwned(this.skins, c.skin), selected: this.skins.equipped === c.skin,
      stage: this.skins.stage[c.skin], copies: skinCopies(this.skins, c.skin), status: c.status.text, tint: c.art.isTinted,
    }));
  }
  ```

#### 함정
- **숨긴 탭의 입력:** 보이지 않는 Container 안의 zone도 Phaser에서 클릭을 받을 수 있다. 탭을 바꿀 때 `z.input.enabled`를 직접 끈다(`showTab`). 안 그러면 전투 아이템 탭에서 클릭이 겹친 용 카드를 눌러 장착이 바뀐다.
- **ESC 리스너:** `on`을 쓴다(지금 코드의 `once`가 아님). T05에서 연출 중 ESC는 무시되어야 하고, 연출이 끝난 뒤 다시 동작해야 한다. KeyboardPlugin은 Scene shutdown 때 리스너를 지우므로 다시 들어와도 쌓이지 않는다(LoadoutScene에서 확인된 동작).
- **이미지 크기:** 텍스처 px 기준이다. 512px 초상화를 world 250으로 보이려면 `setScale(250/512)`. `1/RENDER_SCALE`을 곱하지 말 것(카메라 zoom 2가 이미 해 준다). `fitImage`만 쓴다.
- **초상화 미리 불러오기:** 18장을 상점 preload에서 받는다. Title→Shop 첫 진입은 그만큼 늦다(로컬 수십 ms). e2e는 `waitForFunction(isActive('Shop'))` 뒤 300ms를 기다린다.
- **그라데이션:** `gradientBox`의 그라데이션은 WebGL 전용이다. Phaser AUTO가 WebGL을 고르므로 괜찮다. Canvas로 떨어지면 단색으로 보인다(기능 영향 없음).
- **다른 Scene:** 지금 `SHOP_LAYOUT`, `hovers`, `ownedTexts`, `messageText`를 쓰는 곳은 e2e/shop.mjs뿐이다(계획 때 grep). Title의 상점 버튼(`SceneKeys.Shop`)은 그대로.

### I12. e2e `app/e2e/shop.mjs` (상점 부분 교체)

- 1행 주석: `// Shop (reference design) + loadout window: dragon cards and stages, summon, battle items, back; then held items in the loadout window and the run.`
- 처음부터 `t.check('ESC returns to the title', …)`까지를 아래 흐름으로 바꾼다. 그 뒤(입장 창·게임 부분)는 그대로 둔다.
- 좌표(world = 페이지 좌표, viewport 720×768):
  - 탭: 용 (465, 140), 아이템 (621, 140)
  - 카드: violet (435, 300), jade (543, 300), ice (651, 300), ember (435, 478), pearl (543, 478), obsidian (651, 478)
  - 소환 (543, 650)
  - 구매: 쉴드 (463, 538), 궁극기 (623, 538)
  - 단계: Ⅰ (160, 600), Ⅱ (216, 600), Ⅲ (272, 600)
  - 돌아가기 (84, 48)
- 도우미:
  ```js
  const shop = (fn) => t.page.evaluate((src) => { const s = window.__SKY_GAME__.scene.getScene('Shop'); return new Function('s', `return (${src})(s)`)(s); }, fn.toString());
  const skinsLs = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('skyadventure.skins') ?? 'null'));
  const click = async (x, y, ms = 120) => { await t.page.mouse.click(x, y); await t.sleep(ms); };
  ```
  (`t.game`과 같은 방식. lib에 비슷한 도우미가 있으면 그것을 쓴다.)
- 흐름과 체크:
  1. 준비: coins `'400'`. shop, hof, skins 저장을 지운다. Title restart → 상점 버튼 (360, 432) → `isActive('Shop')` 대기 → 300ms.
     - 체크 'shop opens on the dragon tab: violet owned and selected, five locked in silhouette':
       - tab 'dragons'
       - cardsInfo: violet owned·selected·tint false, 나머지 5개 owned false·tint true·status '미해금'
       - countText '해금 1 / 6'
       - stageImage 키 'shop-dragon-violet-1'
       - coinText '400'
     - 스크린샷 `shop.png`.
  2. 체크 'the stage dragon floats (idle tween)': stageImage.y를 0ms·800ms에 읽어 서로 다르다.
  3. jade 카드 클릭 → 체크 'a locked card only tells how to get it': toastText에 '해금' 포함, 저장 skins null(장착 안 바뀜).
  4. 아이템 탭 클릭 → 체크 'items tab shows shield and ultimate with prices': tab 'items', itemStock.shield '보유 0개', itemStock.ult '보유 0개'. 스크린샷 `shop-items.png`.
     - 숨은 용 카드 자리(543, 300) 클릭 → 체크 'the hidden dragon tab takes no clicks': skins 저장 null, toast에 '해금' 없음(직전 토스트 문구와 비교하거나, 클릭 전에 toastText를 ''로 비우고 비교).
  5. 쉴드 구매 두 번 → 체크:
     - 'buys stack: 400 → 350 → 300, 보유 2개'(coins '300', shop.shield 2, itemStock '보유 2개')
     - 궁극기 구매 → 'ultimate: 300 → 150'(ult 1)
     - coins '100' 넣고 궁극기 → 'short of coins: refused'(coins '100', ult 1, toast에 '부족')
  6. 체크 'hall of fame counts shop purchases': hof.shopBuys === 3.
  7. 용 탭 클릭. coins '1000'. `shop((s) => { const xs = [0.9, 0.2]; s.rand = () => xs.shift() ?? 0; return 1; })` → 소환 클릭(300ms).
     - 체크 'summon: 500 paid, jade unlocked (new)':
       - lastPull.prize `{ kind: 'dragon', skin: 'jade' }`, lastPull.dragon.isNew
       - coins '500'
       - cardsInfo jade owned·tint false
       - countText '해금 2 / 6'
       - toast에 '비취의 용'
       - hof.shopBuys 4
  8. jade 카드 클릭 → 체크 'an owned card equips it: stage shows jade':
     - skins.equipped 'jade'
     - stageImage 키 'shop-dragon-jade-1'
     - nameText '비취의 용'
     - cardsInfo jade selected, violet not selected
  9. Ⅱ 클릭 → 체크 'stage II needs 3 copies': toast에 '3마리', skins.stage.jade 1.
  10. 저장 skins.pulls.jade = 3 → `getScene('Shop').scene.restart()` → 300ms → Ⅱ 클릭.
      - 체크 'stage II opens at 3 copies and is chosen': skins.stage.jade 2, stageImage 'shop-dragon-jade-2', cardsInfo jade status에 'Ⅱ'.
      - 스크린샷 `shop-stage2.png`.
      - Ⅰ 클릭 → 체크 'a lower stage can still be chosen': skins.stage.jade 1.
  11. coins '400' → 소환 클릭 → 체크 'summon refused without 500 coins': coins '400', toast에 '부족', hof.shopBuys 변화 없음.
  12. 돌아가기 클릭 → Title 대기 → 체크 'back button returns to the title'. 상점 다시 열고 ESC → 체크 'ESC returns to the title'(지금 체크 이름 유지).
  13. 저장 skins 지우기(뒤의 게임 부분은 보라 1단계로).

## Acceptance Criteria
- [ ] 레퍼런스처럼 남색 배경, 금장 테두리, 붉은 보석, 진홍 제목판, 금색 버튼으로 보인다(결과 이미지로 확인).
- [ ] 단상의 용이 위아래로 떠 있고, 카드·단계를 고르면 바로 바뀐다.
- [ ] 미해금 카드는 어두운 실루엣 + 자물쇠. 해금 진행도 "해금 N / 6"이 보인다.
- [ ] 아이템 구매·코인 차감·보유 수가 기존 인벤토리와 연동된다. 숨은 탭은 클릭을 받지 않는다.
- [ ] 다른 Scene 동작과 다른 e2e는 그대로 통과한다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run && npm run build` — 통과.
- dev 서버(5180)에서 `node app/e2e/run-all.mjs shop hof` → 통과, 그다음 `node app/e2e/run-all.mjs` 전체(무작위 의존 체크는 단독 재실행으로 확인).
- 결과 이미지: `app/e2e/out/shop.png`, `shop-items.png`, `shop-stage2.png`를 가로로 붙인 `design-assets/shop-t04.png`. `open`. 레퍼런스 `reference/sky_adventure_shop_source/sky_adventure_shop.html` 화면과 분위기를 비교해 보고에 적는다.

## Commit Message
```text
feat(shop): the reference shop drawn in Phaser

Plan: 2026-12-18-dragon-shop
Phase: P01-dragon-shop
Task: T04-shop-scene

- Navy background with the magic platform, gold frames, red gems and gold
  buttons, all Phaser objects
- The equipped dragon floats on the platform; stage buttons pick I / II / III
- Dragon tab: six cards (locked ones as silhouettes with a lock), unlock
  progress and the 500-coin summon; items tab: shield and ultimate
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
