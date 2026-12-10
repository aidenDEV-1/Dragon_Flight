import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { addHover, type Hover } from './hover';
import { COLORS, FONT_FAMILY, GAME_WIDTH } from '../config/constants';
import { SceneKeys, TextureKeys } from '../config/keys';
import { RENDER_SCALE } from '../logic/artScale';
import { loadCoinBank } from '../logic/coinBank';
import { recordShopBuy } from '../logic/hallOfFame';
import { buyItem, loadInventory, SHOP_ITEMS, type ShopItem } from '../logic/shop';

/** world coords on screens/shop.jpg (design-assets/dragon-shop-hof-background.png x 0.60453, y - 15): shield left, ultimate right */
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
  /** half extents of the painted card / back plate with their gems: the hover lifts this much */
  cardReach: { x: 131, y: 184 },
  backReach: { x: 122, y: 25 },
  cardArrowGap: -24, // the cards are 20px apart: the arrows sit on the card frame instead of between them
} as const;

const GOLD = '#f3d38b';

export class ShopScene extends Phaser.Scene {
  private coinText!: Phaser.GameObjects.Text;
  private messageText!: Phaser.GameObjects.Text;
  private ownedTexts = {} as Record<ShopItem, Phaser.GameObjects.Text>;
  hovers = {} as Record<ShopItem | 'back', Hover>;

  constructor() {
    super(SceneKeys.Shop);
  }

  create(): void {
    useHdCamera(this);
    this.hovers = {} as Record<ShopItem | 'back', Hover>; // the last visit's objects are destroyed
    const L = SHOP_LAYOUT;
    const cx = GAME_WIDTH / 2;
    const text = (x: number, y: number, value: string, size: number, color: string, bold = false) =>
      this.add
        .text(x, y, value, {
          fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center',
          stroke: '#1a0608', strokeThickness: 3,
        })
        .setOrigin(0.5);

    this.add.image(0, 0, TextureKeys.ScreenShop).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(-1);
    text(cx, L.titleY, '상점', 30, GOLD, true);
    this.coinText = text(L.coinTextX, L.coinY, '', 18, '#ffe9a8', true).setOrigin(0, 0.5);
    text(cx, L.hintY, '카드를 클릭해서 구매 (각 1개까지)', 12, '#c9d1e8');

    for (const item of ['shield', 'ult'] as const) {
      const def = SHOP_ITEMS[item];
      const x = L.cardX[item];
      const name = text(x, L.nameY, def.title, 20, GOLD, true);
      const desc = text(x, L.descY, def.desc, 14, '#e8ecf8');
      const price = text(L.priceX[item], L.priceY, `${def.price}`, 20, '#ffe9a8', true);
      this.ownedTexts[item] = text(x, L.ownedY, '', 13, COLORS.muted);
      // the card frame is drawn in the art: an invisible zone takes the click
      const card = this.add.zone(x, L.cardY, L.cardW, L.cardH).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.buy(item));
      this.hovers[item] = addHover(this, card, { x, y: L.cardY, w: L.cardW, h: L.cardH }, {
        art: TextureKeys.ScreenShop, grow: [name, desc, price, this.ownedTexts[item]], reach: L.cardReach, arrowGap: L.cardArrowGap,
      });
    }

    this.messageText = text(cx, L.messageY, '', 16, COLORS.text, true);

    const backText = text(cx, L.backY, '← 돌아가기 (ESC)', 17, '#e8ecf8');
    const back = this.add.zone(cx, L.backY, L.backW, 44).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.scene.start(SceneKeys.Title));
    this.hovers.back = addHover(this, back, { x: cx, y: L.backY, w: L.backW, h: 44 }, { art: TextureKeys.ScreenShop, grow: [backText], reach: L.backReach });
    this.input.keyboard!.once('keydown-ESC', () => this.scene.start(SceneKeys.Title));

    this.refresh();
  }

  private buy(item: ShopItem): void {
    const r = buyItem(item);
    if (r.ok) {
      recordShopBuy();
      this.showMessage(`${SHOP_ITEMS[item].title} 구매 완료!`, COLORS.accent);
    } else if (r.reason === 'owned') this.showMessage('이미 보유 중입니다 (1개까지)', COLORS.muted);
    else this.showMessage('코인이 부족합니다', COLORS.danger);
    this.refresh();
  }

  private showMessage(message: string, color: string): void {
    this.messageText.setText(message).setColor(color);
  }

  private refresh(): void {
    this.coinText.setText(`보유 코인  ${loadCoinBank()}`);
    const inv = loadInventory();
    for (const item of ['shield', 'ult'] as const) {
      const owned = inv[item] >= SHOP_ITEMS[item].max;
      this.ownedTexts[item].setText(owned ? '보유 중' : '미보유').setColor(owned ? COLORS.accent : COLORS.muted);
    }
  }
}
