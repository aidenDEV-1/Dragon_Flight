import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { COLORS, FONT_FAMILY, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';
import { loadCoinBank } from '../logic/coinBank';
import { recordShopBuy } from '../logic/hallOfFame';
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
    useHdCamera(this);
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
    if (r.ok) {
      recordShopBuy();
      this.showMessage(`${SHOP_ITEMS[item].title} 구매 완료!`, COLORS.accent);
    }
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
