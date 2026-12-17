import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { addHover, type Hover } from './hover';
import { COLORS, FONT_FAMILY, GAME_TITLE, GAME_WIDTH, HOF_FONT_FAMILY, HOF_FONT_TEXT, TITLE_FONT_FAMILY } from '../config/constants';
import { SceneKeys, TextureKeys } from '../config/keys';
import { RENDER_SCALE } from '../logic/artScale';
import { formatClock } from '../logic/format';
import { loadCoinBank } from '../logic/coinBank';
import { loadLocalBest } from '../logic/localBest';

export type TitleState = 'menu' | 'guide' | 'leaving';

/** world coords on screens/title.jpg (design-assets/dragon-main-menu-hof-background.png x 0.5985, y - 7) */
export const TITLE_LAYOUT = {
  titleY: 135,
  hof: { x: 359, y: 246, w: 362, h: 80 },
  // the info panel's centre gem sits at y 340..350: best score above it, coins below
  bestY: 329,
  coinsY: 361,
  infoMaxW: 290, // the info panel's inner width (x 214..504)
  shop: { x: 359, y: 432, w: 194, h: 50 },
  start: { x: 359, y: 526, w: 430, h: 84 },
  /** half extents of the painted plates with their gems (they stick out of the click boxes): the hover lifts this much */
  reach: { hof: { x: 186, y: 48 }, shop: { x: 108, y: 29 }, start: { x: 238, y: 55 } },
  guide: { x: 360, y: 384, w: 520, h: 280 },
  /** inputs right after the guide opens are ignored (the same key/click must not start the game) */
  guideInputDelayMs: 150,
} as const;

const GOLD = '#f3d38b';

export class TitleScene extends Phaser.Scene {
  state: TitleState = 'menu';
  private guideOpenedAt = 0;
  private guide!: Phaser.GameObjects.Container;
  hovers = {} as Record<'hof' | 'shop' | 'start', Hover>;

  constructor() {
    super(SceneKeys.Title);
  }

  private text(y: number, value: string, size: number, color: string, bold = false, x = GAME_WIDTH / 2): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, value, {
        fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal',
        stroke: '#1a0608', strokeThickness: 3,
      })
      .setOrigin(0.5);
  }

  create(): void {
    useHdCamera(this);
    this.state = 'menu'; // scene objects are reused on restart
    this.hovers = {} as Record<'hof' | 'shop' | 'start', Hover>; // the last run's objects are destroyed
    const L = TITLE_LAYOUT;
    this.add.image(0, 0, TextureKeys.ScreenTitle).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(-1);
    // shrinks a display label until it fits its plate
    const shrink = (t: Phaser.GameObjects.Text, size: number, maxW: number) => {
      for (let s = size; t.width > maxW && s > 20; s -= 1) t.setFontSize(s - 1);
      return t;
    };
    shrink(this.text(L.titleY, GAME_TITLE, 36, GOLD, true, L.hof.x).setFontFamily(TITLE_FONT_FAMILY).setFontStyle('900'), 36, 420);
    const hofTitle = this.text(L.hof.y - 10, HOF_FONT_TEXT, 24, GOLD, true, L.hof.x).setFontFamily(HOF_FONT_FAMILY).setFontStyle('800');
    const hofSub = this.text(L.hof.y + 18, '순위 · 기록 보기', 13, '#c9d1e8', false, L.hof.x);
    const best = loadLocalBest();
    const fit = (t: Phaser.GameObjects.Text) => (t.width > L.infoMaxW ? t.setScale(L.infoMaxW / t.width) : t);
    fit(this.text(
      L.bestY,
      best ? `내 최고 기록 ${best.score}점  (처치 ${best.kills} · ${formatClock(best.survivalMs)})` : '아직 기록이 없습니다',
      17,
      best ? '#ffe9a8' : COLORS.muted,
      false,
      L.hof.x,
    ));
    fit(this.text(L.coinsY, `보유 코인 ● ${loadCoinBank()}`, 16, '#ffe9a8', false, L.hof.x));
    const shopLabel = this.text(L.shop.y, '상점', 20, GOLD, true, L.shop.x);
    const startLabel = shrink(
      this.text(L.start.y, 'START ADVENTURE', 30, '#1c1206', true, L.start.x).setStroke('#ffe082', 0).setFontFamily(TITLE_FONT_FAMILY).setFontStyle('900'),
      30,
      360, // the gold plate's inner width
    );
    this.tweens.add({ targets: startLabel, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // the buttons are drawn in the art: invisible zones take the clicks, the hover lifts the button's piece of the art
    const menu = () => this.state === 'menu';
    const zone = (name: 'hof' | 'shop' | 'start', grow: Phaser.GameObjects.Text[], onClick: () => void) => {
      const b = L[name];
      const z = this.add.zone(b.x, b.y, b.w, b.h).setInteractive({ useHandCursor: true }).on('pointerdown', onClick);
      this.hovers[name] = addHover(this, z, b, { art: TextureKeys.ScreenTitle, grow, enabled: menu, reach: L.reach[name] });
    };
    zone('hof', [hofTitle, hofSub], () => this.go(SceneKeys.HallOfFame));
    zone('shop', [shopLabel], () => this.go(SceneKeys.Shop));
    zone('start', [], () => this.openGuide()); // the START label already pulses its scale: not grown here

    this.guide = this.buildGuide();
    // Enter / Space: menu -> guide, guide -> game (not `once`: the guide needs a second press)
    const kb = this.input.keyboard!;
    const key = () => (this.state === 'menu' ? this.openGuide() : this.startGame());
    kb.on('keydown-ENTER', key);
    kb.on('keydown-SPACE', key);
    this.input.on('pointerdown', () => {
      if (this.state === 'guide') this.startGame(); // anywhere while the guide is open
    });
  }

  /** how-to guide shown between START and the game */
  private buildGuide(): Phaser.GameObjects.Container {
    const L = TITLE_LAYOUT.guide;
    const frame = this.add.rectangle(L.x, L.y, L.w - 14, L.h - 14);
    frame.isFilled = false;
    frame.setStrokeStyle(1, 0xd4a640, 0.5);
    const c = this.add.container(0, 0, [
      this.add.rectangle(360, 384, 720, 768, 0x000000, 0.6),
      this.add.rectangle(L.x, L.y, L.w, L.h, 0x0b1030, 0.96).setStrokeStyle(3, 0xd4a640, 1),
      frame,
      this.text(274, '조작 설명', 24, GOLD, true),
    ]);
    ['이동: 방향키 / WASD', '대쉬: Shift (방향키와 함께)', '궁극기: Space', '쉴드 아이템(상점): Q', '일시정지: ESC'].forEach((line, i) =>
      c.add(this.text(318 + i * 28, line, 17, '#e8ecf8')),
    );
    const hint = this.text(486, 'Enter / Space / 클릭으로 시작', 17, '#ffd54f', true);
    c.add(hint);
    this.tweens.add({ targets: hint, alpha: 0.35, duration: 500, yoyo: true, repeat: -1 });
    return c.setDepth(10).setVisible(false);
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
    Object.values(this.hovers).forEach((h) => h.off());
  }

  private startGame(): void {
    if (this.state !== 'guide' || this.time.now - this.guideOpenedAt < TITLE_LAYOUT.guideInputDelayMs) return;
    this.state = 'leaving';
    this.scene.start(SceneKeys.Loadout);
  }
}
