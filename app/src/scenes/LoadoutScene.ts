import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SceneKeys, TextureKeys } from '../config/keys';
import { RENDER_SCALE } from '../logic/artScale';
import { loadInventory, type ShopItem } from '../logic/shop';

/** what the run takes from the held items (GameScene create data) */
export interface LoadoutChoice {
  shield: boolean;
  ult: boolean;
}

export const LOADOUT_LAYOUT = {
  panel: { x: 360, y: 384, w: 470, h: 300 },
  titleY: 270,
  rowY: { shield: 345, ult: 405 } as Record<ShopItem, number>,
  labelX: 150,
  toggleX: 560,
  startY: 475,
  hintY: 520,
  /** the key/click that opened this window must not start the run */
  inputDelayMs: 150,
} as const;

const GOLD = '#f3d38b';
const ROW_TEXT: Record<ShopItem, (n: number) => string> = {
  shield: (n) => `[1] 쉴드 가져가기 (Q로 사용)   보유 ${n}개`,
  ult: (n) => `[2] 궁극기 쓰기 (ULT ×1로 시작)   보유 ${n}개`,
};

export class LoadoutScene extends Phaser.Scene {
  /** e2e reads it */
  choice: LoadoutChoice = { shield: false, ult: false };
  private held: Record<ShopItem, number> = { shield: 0, ult: 0 };
  private toggles = {} as Record<ShopItem, Phaser.GameObjects.Text>;
  private openedAt = 0;
  private leaving = false;

  constructor() {
    super(SceneKeys.Loadout);
  }

  create(): void {
    useHdCamera(this);
    this.toggles = {} as Record<ShopItem, Phaser.GameObjects.Text>;
    this.leaving = false;
    const inv = loadInventory();
    this.held = { shield: inv.shield, ult: inv.ult };
    this.choice = { shield: inv.shield > 0, ult: inv.ult > 0 };
    if (inv.shield <= 0 && inv.ult <= 0) {
      this.go(); // nothing to choose: straight into the run
      return;
    }
    this.openedAt = this.time.now;
    const L = LOADOUT_LAYOUT;
    const text = (x: number, y: number, value: string, size: number, color: string, bold = false) =>
      this.add.text(x, y, value, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', stroke: '#1a0608', strokeThickness: 3 }).setOrigin(0.5);
    this.add.image(0, 0, TextureKeys.ScreenTitle).setOrigin(0).setScale(1 / RENDER_SCALE);
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setOrigin(0);
    this.add.rectangle(L.panel.x, L.panel.y, L.panel.w, L.panel.h, 0x10142c, 0.95).setStrokeStyle(2, 0xf3d38b);
    text(GAME_WIDTH / 2, L.titleY, '아이템 선택', 26, GOLD, true);
    for (const item of ['shield', 'ult'] as const) {
      const y = L.rowY[item];
      const owned = this.held[item] > 0;
      text(L.labelX, y, ROW_TEXT[item](this.held[item]), 16, owned ? COLORS.text : COLORS.muted).setOrigin(0, 0.5);
      this.toggles[item] = text(L.toggleX, y, '', 18, COLORS.muted, true);
      this.add.zone(GAME_WIDTH / 2, y, L.panel.w - 20, 44).setInteractive({ useHandCursor: owned }).on('pointerdown', () => this.toggle(item));
    }
    const start = text(GAME_WIDTH / 2, L.startY, '시작 (Enter)', 22, COLORS.accent, true);
    this.add.zone(GAME_WIDTH / 2, L.startY, 220, 46).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.go());
    this.tweens.add({ targets: start, alpha: 0.5, duration: 500, yoyo: true, repeat: -1 });
    text(GAME_WIDTH / 2, L.hintY, '1 · 2: 켜고 끄기    ESC: 타이틀', 13, COLORS.muted);
    const kb = this.input.keyboard!;
    kb.on('keydown-ONE', () => this.toggle('shield'));
    kb.on('keydown-TWO', () => this.toggle('ult'));
    kb.on('keydown-ENTER', () => this.go());
    kb.on('keydown-SPACE', () => this.go());
    kb.once('keydown-ESC', () => this.scene.start(SceneKeys.Title));
    this.refresh();
  }

  private ready(): boolean {
    return !this.leaving && this.time.now - this.openedAt >= LOADOUT_LAYOUT.inputDelayMs;
  }

  private toggle(item: ShopItem): void {
    if (!this.ready() || this.held[item] <= 0) return;
    this.choice = { ...this.choice, [item]: !this.choice[item] };
    this.refresh();
  }

  private refresh(): void {
    for (const item of ['shield', 'ult'] as const) {
      const on = this.choice[item];
      this.toggles[item].setText(this.held[item] > 0 ? (on ? 'ON' : 'OFF') : '-').setColor(on ? COLORS.accent : COLORS.muted);
    }
  }

  private go(): void {
    if (this.leaving) return;
    if (this.toggles.shield && !this.ready()) return; // shown: respect the input delay (the instant path has no toggles)
    this.leaving = true;
    this.scene.start(SceneKeys.Game, { ...this.choice } satisfies LoadoutChoice);
  }
}
