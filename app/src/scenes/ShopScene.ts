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
import { buildEggBreak, shardLaunch, shardPose, SUMMON_FX, type EggBreak } from '../logic/summonFx';
import { checkBadge, coinIcon, gem, goldButton, goldFrame, gradientBox, lockIcon, SHOP_ART } from '../ui/shopArt';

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
  summonFx: {
    window: { x: 360, y: 384, w: 440, h: 500 },
    titleY: 168,
    egg: { x: 360, y: 352, scale: 0.62 }, // egg.png 296x332 -> about 184x206 world
    circleR: 132,
    floor: { y: 452, w: 300, h: 70 },
    prizeBox: 230, itemBox: 150,
    textY: 520,
    buttons: { y: 590, h: 42, confirm: { x: 290, w: 120 }, equip: { x: 440, w: 170 }, single: { x: 360, w: 140 } },
  },
} as const;

type PullOk = Extract<GachaResult, { ok: true }>;
const SHARD_KEY = (i: number) => `shop-egg-shard-${i}`;

const fmt = (n: number) => n.toLocaleString('ko-KR');
const ITEMS: readonly ShopItem[] = ['shield', 'ult'];
const ITEM_ICON: Record<ShopItem, string> = { shield: TextureKeys.ShopShield, ult: TextureKeys.ShopUlt };
const TABS: readonly ShopTab[] = ['dragons', 'items'];
const TAB_LABEL: Record<ShopTab, string> = { dragons: '✦ 용 소환', items: '◆ 전투 아이템' };

interface DragonCard {
  skin: SkinId;
  x: number;
  y: number;
  box: Phaser.GameObjects.Graphics;
  art: Phaser.GameObjects.Image;
  marks: Phaser.GameObjects.Graphics;
  name: Phaser.GameObjects.Text;
  status: Phaser.GameObjects.Text;
  hover: boolean;
}

export class ShopScene extends Phaser.Scene {
  tab: ShopTab = 'dragons';
  /** a summon is running: every input is ignored */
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
  private tabZones: Record<ShopTab, Phaser.GameObjects.Zone[]> = { dragons: [], items: [] };
  private cards: DragonCard[] = [];
  private summonG!: Phaser.GameObjects.Graphics;
  private summonLabel!: Phaser.GameObjects.Text;
  private summonNote!: Phaser.GameObjects.Text;
  private summonHover = false;
  private itemButtons = {} as Record<ShopItem, { g: Phaser.GameObjects.Graphics; hover: boolean }>;
  private toastBox!: Phaser.GameObjects.Container;
  private toastBg!: Phaser.GameObjects.Graphics;
  private toastTimer?: Phaser.Time.TimerEvent;
  /** idle | appear | shake | shakeFast | crack1 | crack2 | crack3 | break | reveal | done */
  fxPhase = 'idle';
  /** phases in the order they ran, for the e2e */
  fxLog: string[] = [];
  /** crack segments drawn now (e2e) */
  fxCrackCount = 0;
  fxShards: Phaser.GameObjects.Image[] = [];
  overlay!: Phaser.GameObjects.Container;
  eggBox!: Phaser.GameObjects.Container;
  fxTitle!: Phaser.GameObjects.Text;
  fxText!: Phaser.GameObjects.Text;
  fxButtons!: Phaser.GameObjects.Container;
  private fxBlocker!: Phaser.GameObjects.Rectangle;
  private egg!: Phaser.GameObjects.Image;
  private eggGlow!: Phaser.GameObjects.Image;
  private crackG!: Phaser.GameObjects.Graphics;
  private fxTemp: Phaser.GameObjects.GameObject[] = []; // shards, prize, flash, rays, particles: destroyed on close
  private fxEvents: Phaser.Time.TimerEvent[] = [];
  /** the tiny jitter loop between the fast shake and the break (stopped by breakEgg) */
  private tremble?: Phaser.Time.TimerEvent;
  private eggBreak!: EggBreak & { visible: [Phaser.Math.Vector2, Phaser.Math.Vector2][] };
  private shardBoxes: { bx: number; by: number; bw: number; bh: number }[] = [];
  private revealPull: PullOk | null = null;

  constructor() {
    super(SceneKeys.Shop);
  }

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

  create(): void {
    useHdCamera(this);
    // a new visit: the last visit's objects are destroyed
    this.busy = false;
    this.lastPull = null;
    this.cards = [];
    this.tabZones = { dragons: [], items: [] };
    this.stageButtons = {} as typeof this.stageButtons;
    this.tabArt = {} as typeof this.tabArt;
    this.panels = {} as typeof this.panels;
    this.itemButtons = {} as typeof this.itemButtons;
    this.itemStock = {} as typeof this.itemStock;
    this.summonHover = false;
    this.toastTimer = undefined;
    this.fxPhase = 'idle';
    this.fxLog = [];
    this.fxCrackCount = 0;
    this.fxShards = [];
    this.fxTemp = [];
    this.fxEvents = [];
    this.tremble = undefined;
    this.revealPull = null;
    this.skins = loadSkins();
    this.add.image(0, 0, TextureKeys.ScreenShop).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(-1);
    this.buildTopBar();
    this.buildStage();
    this.buildPanel();
    this.buildDragonTab();
    this.buildItemTab();
    this.buildToast();
    this.buildSummonFx();
    const kb = this.input.keyboard!;
    kb.on('keydown-ESC', () => {
      if (this.fxPhase === 'done') this.closeReveal(false);
      else if (!this.busy) this.scene.start(SceneKeys.Title);
    });
    const confirm = () => {
      if (this.fxPhase === 'done') this.closeReveal(false);
    };
    kb.on('keydown-ENTER', confirm);
    kb.on('keydown-SPACE', confirm);
    this.showTab('dragons');
    this.refresh();
  }

  // ---------- helpers ----------

  private label(x: number, y: number, value: string, size: number, color: string, bold = false): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, value, {
        fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center',
        stroke: '#0a0612', strokeThickness: 3,
      })
      .setOrigin(0.5);
  }

  /** clickable box; clicks are ignored while busy */
  private zone(x: number, y: number, w: number, h: number, onClick: () => void, onHover?: (on: boolean) => void): Phaser.GameObjects.Zone {
    const z = this.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
    z.on('pointerdown', () => {
      if (!this.busy) onClick();
    });
    if (onHover) {
      z.on('pointerover', () => onHover(true));
      z.on('pointerout', () => onHover(false));
    }
    return z;
  }

  /** a portrait that failed to load falls back to stage I, then to the flight sprite */
  protected portraitKey(skin: SkinId, stage: DragonStage): string {
    const key = dragonPortraitKey(skin, stage);
    if (this.textures.exists(key)) return key;
    const first = dragonPortraitKey(skin, 1);
    return this.textures.exists(first) ? first : TextureKeys.Player;
  }

  /** scales `img` to fit w x h world px (textures are in canvas px; the camera zoom is already the 2x) */
  protected fitImage(img: Phaser.GameObjects.Image, w: number, h: number): void {
    const f = img.frame;
    img.setScale(Math.min(w / f.width, h / f.height));
  }

  // ---------- build ----------

  private buildTopBar(): void {
    const L = SHOP_LAYOUT;
    const g = this.add.graphics();
    const T = L.title;
    gradientBox(g, T.x, T.y, T.w, T.h, SHOP_ART.crimsonTop, SHOP_ART.crimsonBottom, 1, 9);
    goldFrame(g, T.x, T.y, T.w, T.h, 9);
    gem(g, T.x - T.w / 2, T.y, 7);
    gem(g, T.x + T.w / 2, T.y, 7);
    this.label(T.x, T.y, '상점', 30, '#fff0bb', true);

    const W = L.wallet;
    const left = W.x - W.w / 2;
    gradientBox(g, W.x, W.y, W.w, W.h, 0x283550, 0x0b1529, 1, 7);
    g.lineStyle(1.5, 0xc49c58, 1).strokeRoundedRect(left, W.y - W.h / 2, W.w, W.h, 7);
    coinIcon(g, left + 20, W.y, 9);
    this.label(left + 36, W.y, '보유 코인', 13, '#e9dcc0').setOrigin(0, 0.5);
    this.coinText = this.label(W.x + W.w / 2 - 14, W.y, '', 18, '#fff0c1', true).setOrigin(1, 0.5);

    const B = L.back;
    const bg = this.add.graphics();
    const drawBack = (hover: boolean) => {
      bg.clear();
      gradientBox(bg, B.x, B.y, B.w, B.h, hover ? 0x46557a : SHOP_ART.tabOffTop, SHOP_ART.tabOffBottom, 1, 6);
      goldFrame(bg, B.x, B.y, B.w, B.h, 6, SHOP_ART.gold, 1.5);
    };
    drawBack(false);
    this.label(B.x, B.y, '← 돌아가기', 15, '#f8dfad', true);
    this.zone(B.x, B.y, B.w, B.h, () => this.scene.start(SceneKeys.Title), drawBack);
  }

  private buildStage(): void {
    const S = SHOP_LAYOUT.stage;
    const glow = this.add.ellipse(S.x, S.glow.y, S.glow.w, S.glow.h, 0x9fe8ff, 0.22).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: glow, alpha: { from: 0.12, to: 0.3 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.stageImage = this.add.image(S.x, S.footY, this.portraitKey('violet', 1)).setOrigin(0.5, 1);
    // idle: the dragon floats over the platform
    this.tweens.add({ targets: this.stageImage, y: S.footY - S.bobPx, duration: S.bobMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const SB = SHOP_LAYOUT.stageButtons;
    for (const stage of DRAGON_STAGES) {
      const x = SB.xs[stage];
      const g = this.add.graphics();
      const label = this.label(x, SB.y, STAGE_LABEL[stage], 16, '#fff0bb', true);
      this.stageButtons[stage] = { g, label };
      this.zone(x, SB.y, SB.w, SB.h, () => this.chooseStage(stage));
    }

    const N = SHOP_LAYOUT.nameplate;
    const g = this.add.graphics();
    gradientBox(g, N.x, N.y, N.w, N.h, SHOP_ART.plateTop, SHOP_ART.plateBottom, 0.95, 9);
    goldFrame(g, N.x, N.y, N.w, N.h, 9);
    gem(g, N.x - N.w / 2, N.y, 6);
    gem(g, N.x + N.w / 2, N.y, 6);
    this.label(N.x, N.tagY, '✓ 현재 선택된 용', 12, '#a5d8a0', true);
    this.nameText = this.label(N.x, N.nameY, '', 24, '#fef3cf', true);
    this.descText = this.label(N.x, N.descY, '', 13, '#d6d6de');
    this.evoText = this.label(N.x, N.evoY, '', 12, '#ffe59c');
  }

  private buildPanel(): void {
    const P = SHOP_LAYOUT.panel;
    const g = this.add.graphics();
    gradientBox(g, P.x, P.y, P.w, P.h, SHOP_ART.panelTop, SHOP_ART.panelBottom, 0.96, 12);
    goldFrame(g, P.x, P.y, P.w, P.h, 12);
    gem(g, P.x, P.y - P.h / 2, 8);
    const T = SHOP_LAYOUT.tabs;
    for (const tab of TABS) {
      const tg = this.add.graphics();
      const label = this.label(T.xs[tab], T.y, TAB_LABEL[tab], 16, '#cbd0e0', true);
      this.tabArt[tab] = { g: tg, label };
      this.zone(T.xs[tab], T.y, T.w, T.h, () => this.showTab(tab));
    }
    const H = SHOP_LAYOUT.heading;
    g.lineStyle(1, SHOP_ART.divider, 0.35).lineBetween(H.x, SHOP_LAYOUT.dividerY, H.countX, SHOP_LAYOUT.dividerY);
    for (const tab of TABS) this.panels[tab] = this.add.container(0, 0);
  }

  private drawTab(tab: ShopTab): void {
    const T = SHOP_LAYOUT.tabs;
    const { g, label } = this.tabArt[tab];
    const on = this.tab === tab;
    g.clear();
    gradientBox(g, T.xs[tab], T.y, T.w, T.h, on ? SHOP_ART.tabOnTop : SHOP_ART.tabOffTop, on ? SHOP_ART.tabOnBottom : SHOP_ART.tabOffBottom, 1, 6);
    g.lineStyle(on ? 2 : 1, on ? SHOP_ART.tabOnBorder : SHOP_ART.tabOffBorder, 1).strokeRoundedRect(T.xs[tab] - T.w / 2, T.y - T.h / 2, T.w, T.h, 6);
    label.setColor(on ? '#fff0bb' : '#cbd0e0');
  }

  private showTab(tab: ShopTab): void {
    this.tab = tab;
    for (const t of TABS) {
      this.panels[t].setVisible(t === tab);
      for (const z of this.tabZones[t]) if (z.input) z.input.enabled = t === tab;
      this.drawTab(t);
    }
  }

  private buildDragonTab(): void {
    const c = this.panels.dragons;
    const H = SHOP_LAYOUT.heading;
    const G = SHOP_LAYOUT.grid;
    c.add(this.label(H.x, H.y, '보유 용', 17, '#f8dd9e', true).setOrigin(0, 0.5));
    this.countText = this.label(H.countX, H.y, '', 13, '#dcd7b9').setOrigin(1, 0.5);
    c.add(this.countText);
    SKIN_IDS.forEach((skin, i) => {
      const x = G.xs[i % 3];
      const y = G.ys[Math.floor(i / 3)];
      const card: DragonCard = {
        skin, x, y, hover: false,
        box: this.add.graphics(),
        art: this.add.image(x, y + G.artY, this.portraitKey(skin, 1)),
        marks: this.add.graphics(),
        name: this.label(x, y + G.nameY, DRAGON_INFO[skin].name, 13, '#fff0ce', true),
        status: this.label(x, y + G.statusY, '', 11, '#a5adc6'),
      };
      const z = this.zone(x, y, G.w, G.h, () => this.equip(skin), (on) => {
        card.hover = on;
        this.drawCard(card);
      });
      c.add([card.box, card.art, card.marks, card.name, card.status, z]);
      this.tabZones.dragons.push(z);
      this.cards.push(card);
    });

    const S = SHOP_LAYOUT.summon;
    const B = S.button;
    const g = this.add.graphics();
    g.lineStyle(1, SHOP_ART.divider, 0.35).lineBetween(H.x, S.dividerY, H.countX, S.dividerY);
    this.summonNote = this.label(B.x, S.noteY, '', 12, '#bfc8df');
    this.summonG = this.add.graphics();
    this.summonLabel = this.label(B.x - 30, B.y, '✦ 용 소환하기', 18, '#30170b', true).setStroke('#ffe9a8', 0);
    const price = this.add.graphics();
    price.lineStyle(1, 0x975b29, 0.4).lineBetween(B.x + 60, B.y - 14, B.x + 60, B.y + 14);
    coinIcon(price, B.x + 78, B.y, 8);
    const priceText = this.label(B.x + 104, B.y, `${GACHA.price}`, 18, '#30170b', true).setStroke('#ffe9a8', 0);
    const z = this.zone(B.x, B.y, B.w, B.h, () => this.summon(), (on) => {
      this.summonHover = on;
      this.drawSummon();
    });
    c.add([g, this.summonNote, this.summonG, this.summonLabel, price, priceText, z]);
    this.tabZones.dragons.push(z);
  }

  private drawCard(card: DragonCard): void {
    const G = SHOP_LAYOUT.grid;
    const owned = isSkinOwned(this.skins, card.skin);
    const selected = this.skins.equipped === card.skin;
    const stage = this.skins.stage[card.skin];
    const { x, y, box, art, marks } = card;
    box.clear();
    marks.clear();
    const [top, bottom, border, width] = !owned
      ? [SHOP_ART.lockedTop, SHOP_ART.lockedBottom, SHOP_ART.lockedBorder, 1.5]
      : selected
        ? [SHOP_ART.selectedTop, SHOP_ART.selectedBottom, SHOP_ART.selectedBorder, 2]
        : [SHOP_ART.cardTop, SHOP_ART.cardBottom, SHOP_ART.cardBorder, 1.5];
    if (selected) box.lineStyle(6, 0xffc256, 0.18).strokeRoundedRect(x - G.w / 2 - 2, y - G.h / 2 - 2, G.w + 4, G.h + 4, 9);
    gradientBox(box, x, y, G.w, G.h, top, bottom, 1, 7);
    box.lineStyle(width, card.hover ? SHOP_ART.hoverBorder : border, 1).strokeRoundedRect(x - G.w / 2, y - G.h / 2, G.w, G.h, 7);
    art.setTexture(this.portraitKey(card.skin, owned ? stage : 1));
    this.fitImage(art, G.artW, G.artH);
    if (!owned) {
      art.setTint(0x2b2f3d).setAlpha(0.96); // dark silhouette
      lockIcon(marks, x, y + G.artY + 6);
      card.name.setColor('#bdc2d1');
      card.status.setText('미해금').setColor('#a5adc6');
    } else {
      art.clearTint().setAlpha(1);
      card.name.setColor('#fff0ce');
      if (selected) {
        checkBadge(marks, x + G.w / 2 - 13, y - G.h / 2 + 13);
        card.status.setText(`선택 중 · ${STAGE_LABEL[stage]}`).setColor('#ffe2a0');
      } else {
        card.status.setText(`보유 ${skinCopies(this.skins, card.skin)}마리 · ${STAGE_LABEL[maxStage(this.skins, card.skin) as DragonStage]}`).setColor('#97d3a3');
      }
    }
  }

  private drawSummon(): void {
    const B = SHOP_LAYOUT.summon.button;
    const enough = loadCoinBank() >= GACHA.price;
    goldButton(this.summonG.clear(), B.x, B.y, B.w, B.h, enough && !this.busy, this.summonHover && enough);
    const w = GACHA.weights;
    this.summonNote.setText(enough ? `꽝 ${w.miss}% · 쉴드 ${w.shield}% · 궁극기 ${w.ult}% · 용 ${w.dragon}%` : '소환에 필요한 코인이 부족합니다.');
    this.summonLabel.setText(this.busy ? '소환 중…' : '✦ 용 소환하기');
  }

  private buildItemTab(): void {
    const c = this.panels.items;
    const H = SHOP_LAYOUT.heading;
    const I = SHOP_LAYOUT.items;
    c.add(this.label(H.x, H.y, '전투 보조 아이템', 17, '#f8dd9e', true).setOrigin(0, 0.5));
    for (const item of ITEMS) {
      const x = I.xs[item];
      const y = I.y;
      const def = SHOP_ITEMS[item];
      const g = this.add.graphics();
      gradientBox(g, x, y, I.w, I.h, SHOP_ART.itemTop, SHOP_ART.itemBottom, 1, 8);
      g.lineStyle(1.5, SHOP_ART.itemBorder, 1).strokeRoundedRect(x - I.w / 2, y - I.h / 2, I.w, I.h, 8);
      g.lineStyle(2, 0x4b3320, 1).strokeRoundedRect(x - I.w / 2 + 3, y - I.h / 2 + 3, I.w - 6, I.h - 6, 6);
      g.fillStyle(0x000000, 0.4).fillRoundedRect(x - 50, y + I.stockY - 12, 100, 24, 4);
      g.lineStyle(1, 0xa1844c, 0.5).strokeRoundedRect(x - 50, y + I.stockY - 12, 100, 24, 4);
      const title = this.label(x, y + I.titleY, def.title, 20, '#ffe4ab', true);
      const icon = this.add.image(x, y + I.artY, ITEM_ICON[item]);
      this.fitImage(icon, I.artSize, I.artSize);
      const s = icon.scale;
      this.tweens.add({ targets: icon, scale: { from: s * 0.92, to: s }, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const desc = this.label(x, y + I.descY, def.desc, 12, '#d5dbed').setLineSpacing(4);
      this.itemStock[item] = this.label(x, y + I.stockY, '', 13, '#fff0bd', true);
      const bg = this.add.graphics();
      this.itemButtons[item] = { g: bg, hover: false };
      const buy = this.label(x - 26, y + I.buyY, '구매', 16, '#30170b', true).setStroke('#ffe9a8', 0);
      const coin = this.add.graphics();
      coinIcon(coin, x + 14, y + I.buyY, 7);
      const price = this.label(x + 38, y + I.buyY, `${def.price}`, 16, '#30170b', true).setStroke('#ffe9a8', 0);
      const z = this.zone(x, y + I.buyY, I.buyW, I.buyH, () => this.buy(item), (on) => {
        this.itemButtons[item].hover = on;
        this.drawItemButton(item);
      });
      c.add([g, title, icon, desc, this.itemStock[item], bg, buy, coin, price, z]);
      this.tabZones.items.push(z);
    }
    c.add(this.label(H.x + (H.countX - H.x) / 2, I.footerY, '구매한 아이템은 보관되고, 판을 시작할 때 쓸지 고릅니다.', 12, '#b9c4dd'));
  }

  private drawItemButton(item: ShopItem): void {
    const I = SHOP_LAYOUT.items;
    const b = this.itemButtons[item];
    const enough = loadCoinBank() >= SHOP_ITEMS[item].price;
    goldButton(b.g.clear(), I.xs[item], I.y + I.buyY, I.buyW, I.buyH, enough, b.hover && enough);
  }

  private buildToast(): void {
    const T = SHOP_LAYOUT.toast;
    this.toastBg = this.add.graphics();
    this.toastText = this.label(0, 0, '', 14, '#fff0c1', true);
    this.toastBox = this.add.container(T.x, T.y, [this.toastBg, this.toastText]).setDepth(50).setAlpha(0);
  }

  // ---------- actions ----------

  private equip(skin: SkinId): void {
    if (!isSkinOwned(this.skins, skin)) {
      this.toast('아직 해금하지 않은 용입니다. 용 소환으로 만나세요!');
      return;
    }
    equipSkin({ skin });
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
    this.refresh();
    this.toast(`${DRAGON_INFO[skin].name} ${STAGE_LABEL[stage]}단계 선택`);
  }

  /** pays (the prize is saved now), then plays the egg in the summon window */
  private summon(): void {
    if (this.busy) return;
    const r = pullGacha(this.rand);
    this.lastPull = r;
    if (!r.ok) {
      this.toast('소환에 필요한 코인이 부족합니다.');
      return;
    }
    this.busy = true; // first: a second click (same frame or later) is ignored by zone()
    recordShopBuy();
    this.skins = loadSkins();
    this.refresh(); // coins drop now; the overlay hides the panel
    this.playSummon(r);
  }

  /** one line for the result */
  describePull(r: Extract<GachaResult, { ok: true }>): string {
    const p = r.prize;
    if (p.kind === 'miss') return '꽝! 알이 비어 있었습니다';
    if (p.kind === 'shield') return '쉴드 1개 획득! 보관함에 추가되었습니다';
    if (p.kind === 'ult') return '궁극기 1개 획득! 보관함에 추가되었습니다';
    const name = DRAGON_INFO[p.skin].name;
    const d = r.dragon!;
    if (d.isNew) return `새로운 용 해금! ${name}`;
    if (d.evolved) return `${name} ${STAGE_LABEL[d.stage]}단계 진화! (보유 ${d.copies}마리)`;
    const next = nextStage(loadSkins(), p.skin);
    return next ? `${name} +1 (보유 ${d.copies}마리 · ${STAGE_LABEL[next.stage]}단계까지 ${next.copies - d.copies}마리)` : `${name} +1 (보유 ${d.copies}마리)`;
  }

  private buy(item: ShopItem): void {
    const r = buyItem(item);
    if (r.ok) {
      recordShopBuy();
      this.toast(`${SHOP_ITEMS[item].title} 1개 구매 완료`);
    } else this.toast('보유 코인이 부족합니다.');
    this.refresh();
  }

  toast(message: string): void {
    const T = SHOP_LAYOUT.toast;
    this.toastText.setText(message);
    const w = this.toastText.width + T.padX * 2;
    this.toastBg.clear().fillStyle(0x172344, 0.96).fillRoundedRect(-w / 2, -T.h / 2, w, T.h, 9);
    this.toastBg.lineStyle(1, 0xc5a267, 1).strokeRoundedRect(-w / 2, -T.h / 2, w, T.h, 9);
    this.tweens.killTweensOf(this.toastBox);
    this.toastBox.setAlpha(0).setY(T.y + 10);
    this.tweens.add({ targets: this.toastBox, alpha: 1, y: T.y, duration: 180, ease: 'Quad.easeOut' });
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(T.showMs, () => this.tweens.add({ targets: this.toastBox, alpha: 0, duration: 200 }));
  }

  protected refresh(): void {
    this.skins = loadSkins();
    const coins = loadCoinBank();
    this.coinText.setText(fmt(coins));
    this.countText.setText(`해금 ${SKIN_IDS.filter((id) => isSkinOwned(this.skins, id)).length} / ${SKIN_IDS.length}`);

    const eq = this.skins.equipped;
    const stage = this.skins.stage[eq];
    const S = SHOP_LAYOUT.stage;
    this.stageImage.setTexture(this.portraitKey(eq, stage));
    this.fitImage(this.stageImage, S.maxW, S.maxH);
    this.nameText.setText(DRAGON_INFO[eq].name);
    this.descText.setText(DRAGON_INFO[eq].desc);
    const copies = skinCopies(this.skins, eq);
    const next = nextStage(this.skins, eq);
    this.evoText.setText(next ? `진화 ${copies} / ${next.copies}마리 → ${STAGE_LABEL[next.stage]}단계` : `최종 Ⅲ단계 · 보유 ${copies}마리`);

    const SB = SHOP_LAYOUT.stageButtons;
    const max = maxStage(this.skins, eq);
    for (const s of DRAGON_STAGES) {
      const { g, label } = this.stageButtons[s];
      const x = SB.xs[s];
      g.clear();
      if (s === stage) {
        gradientBox(g, x, SB.y, SB.w, SB.h, SHOP_ART.tabOnTop, SHOP_ART.tabOnBottom, 1, 5);
        g.lineStyle(2, SHOP_ART.tabOnBorder, 1).strokeRoundedRect(x - SB.w / 2, SB.y - SB.h / 2, SB.w, SB.h, 5);
        label.setColor('#fff0bb');
      } else if (s <= max) {
        gradientBox(g, x, SB.y, SB.w, SB.h, SHOP_ART.tabOffTop, SHOP_ART.tabOffBottom, 1, 5);
        g.lineStyle(1.5, SHOP_ART.cardBorder, 1).strokeRoundedRect(x - SB.w / 2, SB.y - SB.h / 2, SB.w, SB.h, 5);
        label.setColor('#e8dcc0');
      } else {
        g.fillStyle(SHOP_ART.greyBottom, 0.95).fillRoundedRect(x - SB.w / 2, SB.y - SB.h / 2, SB.w, SB.h, 5);
        g.lineStyle(1.5, SHOP_ART.lockedBorder, 1).strokeRoundedRect(x - SB.w / 2, SB.y - SB.h / 2, SB.w, SB.h, 5);
        label.setColor('#7d8496');
      }
    }

    for (const card of this.cards) this.drawCard(card);
    this.drawSummon();
    const inv = loadInventory();
    for (const item of ITEMS) {
      this.itemStock[item].setText(`보유 ${inv[item]}개`);
      this.drawItemButton(item);
    }
  }

  // ---------- summon window (the egg breaks) ----------

  private eggSize(): { w: number; h: number } {
    const src = this.textures.get(TextureKeys.ShopEgg).getSourceImage() as HTMLImageElement;
    return { w: src.width, h: src.height };
  }

  /** the spark texture and the 20 shard textures cut from the egg art along the crack lines (made once per game) */
  private ensureFxTextures(): void {
    if (!this.textures.exists(TextureKeys.ShopGlow)) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      for (let r = 8; r >= 1; r--) g.fillStyle(0xffffff, 0.14 + (8 - r) * 0.1).fillCircle(8, 8, r);
      g.generateTexture(TextureKeys.ShopGlow, 16, 16);
      g.destroy();
    }
    const src = this.textures.get(TextureKeys.ShopEgg).getSourceImage() as HTMLImageElement;
    const { w, h } = this.eggSize();
    const egg = buildEggBreak(w, h);
    // only cracks over the egg's pixels are drawn (the grid also covers the transparent corners)
    const solid = (p: { x: number; y: number }) => (this.textures.getPixelAlpha(Math.round(p.x), Math.round(p.y), TextureKeys.ShopEgg) ?? 0) >= 200;
    const visible = egg.cracks
      .filter(([a, b]) => solid({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }))
      .map(([a, b]) => [new Phaser.Math.Vector2(a.x, a.y), new Phaser.Math.Vector2(b.x, b.y)] as [Phaser.Math.Vector2, Phaser.Math.Vector2]);
    this.eggBreak = { ...egg, visible };
    this.shardBoxes = egg.shards.map((s, i) => {
      const xs = s.points.map((p) => p.x);
      const ys = s.points.map((p) => p.y);
      const bx = Math.floor(Math.min(...xs));
      const by = Math.floor(Math.min(...ys));
      const bw = Math.max(1, Math.ceil(Math.max(...xs)) - bx);
      const bh = Math.max(1, Math.ceil(Math.max(...ys)) - by);
      const key = SHARD_KEY(i);
      if (!this.textures.exists(key)) {
        const tex = this.textures.createCanvas(key, bw, bh);
        if (tex) {
          const ctx = tex.getContext();
          ctx.beginPath();
          s.points.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x - bx, p.y - by) : ctx.lineTo(p.x - bx, p.y - by)));
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(src, -bx, -by);
          tex.refresh();
        }
      }
      return { bx, by, bw, bh };
    });
  }

  private buildSummonFx(): void {
    this.ensureFxTextures();
    const L = SHOP_LAYOUT.summonFx;
    const Wn = L.window;
    const E = L.egg;
    this.overlay = this.add.container(0, 0).setDepth(100).setVisible(false);
    // swallows clicks so nothing under the window reacts (switched with the window: hidden objects still take input)
    this.fxBlocker = this.add.rectangle(360, 384, 720, 768, 0x050815, 0.82).setInteractive();
    this.fxBlocker.input!.enabled = false;
    const haze = this.add.graphics();
    for (let k = 0; k < 6; k++) haze.fillStyle(0x341f57, 0.06).fillCircle(Wn.x, Wn.y, 340 - k * 56);
    const box = this.add.graphics();
    gradientBox(box, Wn.x, Wn.y, Wn.w, Wn.h, 0x1d3055, 0x17112c, 0.97, 14);
    goldFrame(box, Wn.x, Wn.y, Wn.w, Wn.h, 14);
    gem(box, Wn.x, Wn.y - Wn.h / 2, 8);
    this.fxTitle = this.label(Wn.x, L.titleY, '', 24, '#ffdfa0', true);

    const circle = this.add.graphics({ x: E.x, y: E.y });
    circle.lineStyle(2, 0xfed98a, 0.65);
    for (let k = 0; k < 24; k++) {
      const a = Phaser.Math.DegToRad(k * 15);
      circle.beginPath().arc(0, 0, L.circleR, a, a + Phaser.Math.DegToRad(7)).strokePath();
    }
    const arcs: [number, number, number][] = [[18, 25, 0xf4c965], [108, 118, 0x7ad8ff], [205, 216, 0xf4c965], [295, 306, 0x7ad8ff]];
    for (const [from, to, color] of arcs) {
      circle.lineStyle(4, color, 0.7).beginPath().arc(0, 0, L.circleR + 8, Phaser.Math.DegToRad(from), Phaser.Math.DegToRad(to)).strokePath();
    }
    circle.lineStyle(1.5, 0xe4bafa, 0.25).strokeCircle(0, 0, L.circleR * 0.8);
    this.tweens.add({ targets: circle, angle: 360, duration: 3000, repeat: -1 });
    const floor = this.add.ellipse(E.x, L.floor.y, L.floor.w, L.floor.h, 0xa1ebff, 0.35).setBlendMode(Phaser.BlendModes.ADD);

    this.egg = this.add.image(0, 0, TextureKeys.ShopEgg).setScale(E.scale);
    this.eggGlow = this.add.image(0, 0, TextureKeys.ShopEgg).setScale(E.scale).setTintFill(0xfff6d8).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.crackG = this.add.graphics();
    this.eggBox = this.add.container(E.x, E.y, [this.egg, this.eggGlow, this.crackG]);
    this.fxText = this.label(Wn.x, L.textY, '', 15, '#dce3fa').setWordWrapWidth(400);
    this.fxButtons = this.add.container(0, 0);
    this.overlay.add([this.fxBlocker, haze, box, this.fxTitle, circle, floor, this.eggBox, this.fxText, this.fxButtons]);
  }

  private playSummon(r: PullOk): void {
    const F = SUMMON_FX;
    const E = SHOP_LAYOUT.summonFx.egg;
    this.revealPull = r;
    this.fxLog = [];
    this.fxCrackCount = 0;
    this.crackG.clear();
    this.fxButtons.removeAll(true);
    this.fxText.setText('고대의 알에 마력이 모이고 있습니다...').setColor('#dce3fa');
    this.fxTitle.setText('용을 소환하는 중');
    this.overlay.setVisible(true);
    this.fxBlocker.input!.enabled = true;
    this.eggBox.setVisible(true).setPosition(E.x, E.y).setAngle(0);
    this.eggGlow.setAlpha(0);
    const phase = (name: string) => {
      this.fxPhase = name;
      this.fxLog.push(name);
    };
    const at = (ms: number, fn: () => void) => this.fxEvents.push(this.time.delayedCall(ms, fn));

    phase('appear');
    this.egg.setScale(E.scale * 0.5).setAlpha(0);
    this.tweens.add({ targets: this.egg, scale: E.scale, alpha: 1, duration: F.appearMs, ease: 'Back.easeOut' });

    const swing = (swings: number, swingMs: number, deg: number) =>
      this.tweens.addCounter({
        from: 0, to: 1, duration: swings * swingMs,
        onUpdate: (tw) => {
          const a = deg * Math.sin(Math.PI * swings * (tw.getValue() ?? 0));
          this.eggBox.setAngle(a).setX(E.x + a * 0.6);
        },
      });
    const slowEnd = F.appearMs + F.slowSwings * F.slowSwingMs;
    const fastEnd = slowEnd + F.fastSwings * F.fastSwingMs;
    at(F.appearMs, () => {
      phase('shake');
      swing(F.slowSwings, F.slowSwingMs, F.slowDeg);
    });
    at(slowEnd, () => {
      phase('shakeFast');
      swing(F.fastSwings, F.fastSwingMs, F.fastDeg);
    });
    F.crackAtMs.forEach((ms, k) =>
      at(ms, () => {
        phase(`crack${k + 1}`);
        this.drawCracks(F.crackShare[k]);
        this.tweens.add({ targets: this.eggGlow, alpha: { from: 0.45, to: this.eggGlow.alpha }, duration: 160 }); // a blink on each crack
        this.cameras.main.shake(80, 0.002);
      }),
    );
    at(fastEnd, () => {
      this.tremble = this.time.addEvent({
        delay: F.trembleMs, loop: true,
        callback: () => this.eggBox.setAngle(0).setX(E.x + Phaser.Math.Between(-F.tremblePx, F.tremblePx)),
      });
    });
    at(F.glowFromMs, () => this.tweens.add({ targets: this.eggGlow, alpha: 0.85, duration: F.breakAtMs - F.glowFromMs, ease: 'Quad.easeIn' }));
    at(F.breakAtMs, () => {
      phase('break');
      this.breakEgg(r);
    });
    at(F.revealAtMs, () => {
      phase('reveal');
      this.revealPrize(r);
    });
    at(F.doneAtMs, () => {
      phase('done');
      this.finishReveal(r);
    });
  }

  /** draws the first `share` of the visible crack segments (they start near the top centre and spread) */
  private drawCracks(share: number): void {
    const s = SHOP_LAYOUT.summonFx.egg.scale;
    const { w, h } = this.eggSize();
    const ox = w / 2;
    const oy = h / 2;
    const segs = this.eggBreak.visible.slice(0, Math.ceil(this.eggBreak.visible.length * share));
    this.crackG.clear();
    for (const [width, color, alpha] of [[5, 0xffe08a, 0.35], [2, 0x2a0e04, 1]] as const) {
      this.crackG.lineStyle(width, color, alpha);
      for (const [a, b] of segs) this.crackG.lineBetween((a.x - ox) * s, (a.y - oy) * s, (b.x - ox) * s, (b.y - oy) * s);
    }
    this.fxCrackCount = segs.length;
  }

  /** the egg is swapped for its 20 shards, which fly apart; flash, rays and sparks */
  private breakEgg(r: PullOk): void {
    const F = SUMMON_FX;
    const E = SHOP_LAYOUT.summonFx.egg;
    this.tremble?.remove(false); // the reveal / done calls booked in playSummon stay
    this.tremble = undefined;
    this.eggBox.setVisible(false).setAngle(0).setX(E.x);
    const { w, h } = this.eggSize();
    this.fxShards = this.eggBreak.shards.map((shard, i) => {
      const b = this.shardBoxes[i];
      const sx = E.x + (b.bx + b.bw / 2 - w / 2) * E.scale;
      const sy = E.y + (b.by + b.bh / 2 - h / 2) * E.scale;
      const img = this.add.image(sx, sy, SHARD_KEY(i)).setScale(E.scale).setDepth(101);
      const launch = shardLaunch(shard, w, h, E.scale, i);
      this.tweens.addCounter({
        from: 0, to: F.shardMs, duration: F.shardMs,
        onUpdate: (tw) => {
          const p = shardPose(launch, tw.getValue() ?? 0);
          img.setPosition(sx + p.dx, sy + p.dy).setAngle(p.angle).setAlpha(p.alpha);
        },
      });
      this.fxTemp.push(img);
      return img;
    });
    const flash = this.add.circle(E.x, E.y, 60, 0xffffff, 0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(102);
    this.tweens.add({ targets: flash, scale: 4, alpha: 0, duration: F.flashMs, ease: 'Quad.easeOut' });
    const rays = this.add.graphics({ x: E.x, y: E.y }).setBlendMode(Phaser.BlendModes.ADD).setDepth(101);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const d = Phaser.Math.DegToRad(4);
      rays.fillStyle(0xfff3c4, 0.5).fillTriangle(0, 0, Math.cos(a - d) * 260, Math.sin(a - d) * 260, Math.cos(a + d) * 260, Math.sin(a + d) * 260);
    }
    this.tweens.add({ targets: rays, angle: 40, alpha: { from: 0.9, to: 0 }, duration: F.raysMs, ease: 'Sine.easeOut' });
    const p = r.prize;
    const tint = p.kind === 'dragon' ? Phaser.Display.Color.HexStringToColor(DRAGON_INFO[p.skin].color).color : p.kind === 'miss' ? 0x9aa0ad : 0x9fe8ff;
    const sparks = this.add
      .particles(E.x, E.y, TextureKeys.ShopGlow, {
        speed: { min: 120, max: 340 }, angle: { min: 0, max: 360 }, scale: { start: 0.9, end: 0 }, alpha: { start: 1, end: 0 },
        lifespan: { min: 600, max: 1100 }, gravityY: 160, tint: [0xfff0aa, 0xffd360, 0x9fe8ff, tint], blendMode: 'ADD', emitting: false,
      })
      .setDepth(103);
    sparks.explode(p.kind === 'miss' ? Math.round(F.particles / 3) : F.particles);
    this.cameras.main.shake(140, 0.004);
    this.fxTemp.push(flash, rays, sparks);
  }

  /** the prize pops out of the light (a miss is only a puff of smoke) */
  private revealPrize(r: PullOk): void {
    const F = SUMMON_FX;
    const L = SHOP_LAYOUT.summonFx;
    const E = L.egg;
    const p = r.prize;
    if (p.kind === 'miss') {
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const d = Phaser.Math.Between(40, 90);
        const puff = this.add.circle(E.x, E.y, Phaser.Math.Between(10, 18), 0x8a8fa0, 0.6).setDepth(102);
        this.tweens.add({ targets: puff, x: E.x + Math.cos(a) * d, y: E.y + Math.sin(a) * d, alpha: 0, scale: 1.6, duration: 500, ease: 'Quad.easeOut' });
        this.fxTemp.push(puff);
      }
      return;
    }
    const img = this.add.image(E.x, E.y, p.kind === 'dragon' ? this.portraitKey(p.skin, r.dragon!.stage) : ITEM_ICON[p.kind]).setDepth(102);
    const size = p.kind === 'dragon' ? L.prizeBox : L.itemBox;
    this.fitImage(img, size, size);
    const s = img.scale;
    img.setScale(s * 0.2).setAlpha(0).setTintFill(0xffffff);
    this.tweens.chain({
      targets: img,
      tweens: [
        { scale: s * 1.1, alpha: 1, duration: F.revealMs * 0.65, ease: 'Back.easeOut' },
        { scale: s, duration: F.revealMs * 0.35, ease: 'Sine.easeOut' },
        { y: E.y - 4, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' },
      ],
    });
    this.fxEvents.push(this.time.delayedCall(120, () => img.clearTint()));
    this.fxTemp.push(img);
  }

  private finishReveal(r: PullOk): void {
    const p = r.prize;
    const d = r.dragon;
    this.fxTitle.setText(p.kind === 'dragon' ? (d!.isNew ? '새로운 용 해금!' : d!.evolved ? '진화!' : '용 소환 성공') : p.kind === 'miss' ? '꽝…' : '아이템 획득!');
    this.fxText.setText(this.describePull(r)).setColor(p.kind === 'dragon' ? DRAGON_INFO[p.skin].color : '#dce3fa');
    if (p.kind === 'dragon') {
      const E = SHOP_LAYOUT.summonFx.egg;
      const glitter = this.add
        .particles(E.x, E.y, TextureKeys.ShopGlow, {
          frequency: 70, lifespan: 900, speed: { min: 20, max: 60 }, quantity: 1, scale: { start: 0.7, end: 0 }, alpha: { start: 1, end: 0 },
          tint: [0xfff0aa, Phaser.Display.Color.HexStringToColor(DRAGON_INFO[p.skin].color).color], blendMode: 'ADD',
          emitZone: { type: 'edge', source: new Phaser.Geom.Circle(0, 0, 110), quantity: 24 },
        })
        .setDepth(103);
      this.fxEvents.push(this.time.delayedCall(1200, () => glitter.stop()));
      this.fxTemp.push(glitter);
    }
    this.showFxButtons(r);
  }

  /** result buttons: plain zones (zone() drops clicks while busy, and the window is busy until closed) */
  private showFxButtons(r: PullOk): void {
    const B = SHOP_LAYOUT.summonFx.buttons;
    const add = (x: number, w: number, text: string, gold: boolean, equip: boolean) => {
      const g = this.add.graphics();
      const draw = (hover: boolean) => {
        g.clear();
        if (gold) goldButton(g, x, B.y, w, B.h, true, hover);
        else {
          gradientBox(g, x, B.y, w, B.h, hover ? 0x34405f : 0x27304b, 0x161b2c, 1, 7);
          g.lineStyle(1, 0xcbac6d, 1).strokeRoundedRect(x - w / 2, B.y - B.h / 2, w, B.h, 7);
        }
      };
      draw(false);
      const label = this.label(x, B.y, text, 16, gold ? '#30170b' : '#f8dfad', true);
      if (gold) label.setStroke('#ffe9a8', 0);
      const z = this.add.zone(x, B.y, w, B.h).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => this.closeReveal(equip));
      z.on('pointerover', () => draw(true));
      z.on('pointerout', () => draw(false));
      this.fxButtons.add([g, label, z]);
    };
    if (r.prize.kind === 'dragon') {
      add(B.confirm.x, B.confirm.w, '확인', false, false);
      add(B.equip.x, B.equip.w, '이 용 선택하기', true, true);
    } else add(B.single.x, B.single.w, '확인', true, false);
  }

  private closeReveal(equip: boolean): void {
    const r = this.revealPull;
    if (this.fxPhase !== 'done' || !r) return;
    if (equip && r.prize.kind === 'dragon') {
      equipSkin({ skin: r.prize.skin, stage: r.dragon!.stage });
      this.toast(`${DRAGON_INFO[r.prize.skin].name} ${STAGE_LABEL[r.dragon!.stage]}단계 선택 완료`);
    }
    for (const o of this.fxTemp) o.destroy();
    this.fxTemp = [];
    this.fxShards = [];
    this.tremble?.remove(false);
    this.tremble = undefined;
    for (const e of this.fxEvents) e.remove(false);
    this.fxEvents = [];
    this.fxButtons.removeAll(true);
    this.overlay.setVisible(false);
    this.fxBlocker.input!.enabled = false;
    this.revealPull = null;
    this.fxPhase = 'idle';
    this.busy = false;
    this.skins = loadSkins();
    this.refresh();
  }

  /** e2e: what each card shows */
  cardsInfo(): { skin: SkinId; owned: boolean; selected: boolean; stage: DragonStage; copies: number; status: string; tint: boolean }[] {
    return this.cards.map((c) => ({
      skin: c.skin,
      owned: isSkinOwned(this.skins, c.skin),
      selected: this.skins.equipped === c.skin,
      stage: this.skins.stage[c.skin],
      copies: skinCopies(this.skins, c.skin),
      status: c.status.text,
      tint: c.art.isTinted,
    }));
  }
}
