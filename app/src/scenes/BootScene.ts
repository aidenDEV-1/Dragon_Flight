import Phaser from 'phaser';
import { RENDER_SCALE } from '../logic/artScale';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, HOF_FONT_FAMILY, HOF_FONT_TEXT, TITLE_FONT_FAMILY } from '../config/constants';
import { AnimKeys, BOSS_BLOOD_KEYS, SceneKeys, TextureKeys } from '../config/keys';
import { defenderRingAlpha, type ShipKind } from '../logic/enemyStats';
import { UFO_FACE, UFO_SIZE } from '../logic/ufoArt';
import { composeUfo, type FaceDrawer } from '../art/ufoCanvas';
import { coverCrop, FACE_COUNT_KEY, faceTextureKey } from '../logic/faces';

type Draw = (g: Phaser.GameObjects.Graphics) => void;

interface TextureSpec {
  key: string;
  width: number;
  height: number;
  draw: Draw;
  /** drawn at this pixel density (width/height stay in 1x units; the texture is width*density x height*density) */
  density?: number;
}

const STAR_COUNT = 150; // ~same density on the 720px field

/** Photos dropped into src/assets/faces (gitignored), collected at build time; sorted for a stable order. */
const FACE_URLS: string[] = Object.entries(
  import.meta.glob('../assets/faces/*.{png,jpg,jpeg,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>,
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, url]) => url);

/** Dragon boss art (src/assets/boss, gitignored: has the user's photo). Missing = the drawn boss textures. */
const BOSS_DRAGON_URL: string | undefined = Object.values(
  import.meta.glob('../assets/boss/boss-dragon.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>,
)[0];
/** face blood overlays (gitignored, app/src/assets/boss/boss-dragon-blood-1..4.png); used only when all 4 exist */
const BOSS_BLOOD_URLS: string[] = Object.entries(
  import.meta.glob('../assets/boss/boss-dragon-blood-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>,
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, url]) => url);

/** UFO sprites cut from design-assets/ufo-ref by prepare-sprites.py (face window aligned to UFO_FACE[kind]) */
const UFO_SPRITES = ['normal', 'charger', 'sniper', 'drone', 'defender', 'defender-broken'] as const;
const spriteKey = (name: (typeof UFO_SPRITES)[number]): string => `ufo-sprite-${name}`;

/** [texture key, kind, shield opacity]: defender stages fade the shield art over the broken one */
export const UFO_TEXTURES: [string, ShipKind, number][] = [
  [TextureKeys.Enemy, 'normal', 0],
  [TextureKeys.EnemyCharger, 'charger', 0],
  [TextureKeys.EnemySniper, 'sniper', 0], // barrel points down; rotate by (aim - π/2)
  [TextureKeys.EnemyDrone, 'drone', 0], // faces down; rotate by (aim - π/2)
  [TextureKeys.EnemyDefender, 'defender', defenderRingAlpha(3) / defenderRingAlpha(3)],
  [TextureKeys.EnemyDefenderS2, 'defender', defenderRingAlpha(2) / defenderRingAlpha(3)],
  [TextureKeys.EnemyDefenderS1, 'defender', defenderRingAlpha(1) / defenderRingAlpha(3)],
  [TextureKeys.EnemyDefenderBroken, 'defender', 0], // same size: swapping keeps the body
];

/** (Re)builds one UFO canvas texture; `face` replaces the alien in the window (photo faces). */
export function createUfoTexture(
  textures: Phaser.Textures.TextureManager,
  key: string,
  kind: ShipKind,
  shieldOpacity: number,
  face?: FaceDrawer,
): void {
  if (textures.exists(key)) textures.remove(key);
  const px = UFO_SIZE[kind] * RENDER_SCALE;
  const tex = textures.createCanvas(key, px, px);
  if (!tex) return;
  const img = (name: (typeof UFO_SPRITES)[number]) => textures.get(spriteKey(name)).getSourceImage() as CanvasImageSource;
  const defender = kind === 'defender';
  const base = img(defender ? 'defender-broken' : kind);
  const shield = defender ? img('defender') : undefined;
  composeUfo(tex.context, px, UFO_FACE[kind], base, shield, shieldOpacity, face);
  tex.refresh();
}

/**
 * Composes the `kind` UFO again into `outKey` (UFO_TEXTURES key + `@n`) with `faceKey` (any loaded texture) in the
 * face window instead of the alien: centered square crop covering the window square. createUfoTexture clips it to
 * the window (UFO_FACE[kind]) and draws the glass on top; defender stages keep their shield layer under the face.
 */
export function bakeFaceTexture(
  textures: Phaser.Textures.TextureManager,
  kind: ShipKind,
  shieldOpacity: number,
  faceKey: string,
  outKey: string,
): void {
  const photo = textures.get(faceKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const c = coverCrop(photo.width, photo.height);
  createUfoTexture(textures, outKey, kind, shieldOpacity, (ctx, win) => {
    ctx.drawImage(photo, c.sx, c.sy, c.size, c.size, win.cx - win.r, win.cy - win.r, win.r * 2, win.r * 2);
  });
}

/** Bakes every base texture for each face key (face i+1 = faceKeys[i]) and stores the count in the registry. */
export function bakeFaces(scene: Phaser.Scene, faceKeys: string[]): void {
  faceKeys.forEach((faceKey, i) => {
    for (const [baseKey, kind, op] of UFO_TEXTURES) bakeFaceTexture(scene.textures, kind, op, faceKey, faceTextureKey(baseKey, i + 1));
  });
  scene.registry.set(FACE_COUNT_KEY, faceKeys.length);
}

const ITEM_SIZE = 28;

/** Rounded dark box with a gloss band and a colored rim; item icons draw on top. */
function itemBox(g: Phaser.GameObjects.Graphics, rim: number): void {
  g.fillStyle(0x1a2340, 1);
  g.fillRoundedRect(1, 1, 26, 26, 6);
  g.fillStyle(0xffffff, 0.12);
  g.fillRoundedRect(3, 3, 22, 9, 4);
  g.lineStyle(2, rim, 1);
  g.strokeRoundedRect(1, 1, 26, 26, 6);
}

/** 5-point star polygon (10 points, starting at the top). */
function starPoints(cx: number, cy: number, outer: number, inner: number): Phaser.Types.Math.Vector2Like[] {
  return Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? inner : outer;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });
}

/** n-point burst polygon (2n points, starting at the top). */
function burstPoints(cx: number, cy: number, outer: number, inner: number, n: number): Phaser.Types.Math.Vector2Like[] {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const r = i % 2 ? inner : outer;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });
}

const TEXTURES: TextureSpec[] = [
  {
    // boss blood drop (T08): dark red with a small highlight
    key: TextureKeys.BloodDrop,
    density: RENDER_SCALE,
    width: 8,
    height: 8,
    draw: (g) => {
      g.fillStyle(0x9b0010);
      g.fillCircle(4, 4, 3.5);
      g.fillStyle(0xd32f2f, 0.9);
      g.fillCircle(3, 3, 1.2);
    },
  },
  {
    // boss blood spray: a streak pointing along +x (particles rotate it to their velocity)
    key: TextureKeys.BloodStreak,
    density: RENDER_SCALE,
    width: 12,
    height: 5,
    draw: (g) => {
      g.fillStyle(0x8a000c);
      g.fillEllipse(6, 2.5, 12, 4.4);
      g.fillStyle(0xb3001a, 0.95);
      g.fillCircle(9.2, 2.5, 2.2); // heavier head, thin tail behind it
      g.fillStyle(0xe53935, 0.6);
      g.fillCircle(9.6, 1.9, 0.8);
    },
  },
  {
    // defender shot: red, a bit thicker than other enemy bullets (14px vs 8px)
    key: TextureKeys.EnemyBulletLarge,
    density: RENDER_SCALE,
    width: 14,
    height: 14,
    draw: (g) => {
      g.fillStyle(COLORS.defenderCore);
      g.fillCircle(7, 7, 7);
      g.fillStyle(0xffcdd2, 1);
      g.fillCircle(7, 7, 3);
    },
  },
  {
    // falls straight down: flame tail on top, ball at (14, 26) r 13
    key: TextureKeys.Meteor,
    density: RENDER_SCALE,
    width: 28,
    height: 40,
    draw: (g) => {
      g.fillStyle(0xff6d00, 0.45);
      g.fillTriangle(3, 24, 25, 24, 14, 0);
      g.fillStyle(0xffab00, 0.7);
      g.fillTriangle(7, 24, 21, 24, 14, 6);
      g.fillStyle(0xbf360c);
      g.fillCircle(14, 26, 13);
      g.fillStyle(0xff6d00);
      g.fillCircle(14, 27, 10.5);
      g.fillStyle(0xffd54f);
      g.fillCircle(14, 28, 6.5);
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(14, 29, 3);
    },
  },
  {
    key: TextureKeys.Coin,
    density: RENDER_SCALE,
    width: 18,
    height: 18,
    draw: (g) => {
      g.fillStyle(0xffa000);
      g.fillCircle(9, 9, 9); // darker rim
      g.fillStyle(COLORS.coin);
      g.fillCircle(9, 9, 7); // face
      g.fillStyle(0xfff8e1);
      g.fillRect(8, 5, 2, 8); // mark
      g.fillStyle(0xffffff, 0.8);
      g.fillCircle(6, 6, 1.5); // shine
    },
  },
  {
    // diamond (max-level P roll, worth COIN.diamondValue): brilliant cut, coin-sized
    key: TextureKeys.Diamond,
    density: RENDER_SCALE,
    width: 18,
    height: 18,
    draw: (g) => {
      const L = { x: 1, y: 7 }, R = { x: 17, y: 7 }, TL = { x: 5, y: 2 }, TR = { x: 13, y: 2 };
      const CL = { x: 6.5, y: 7 }, CR = { x: 11.5, y: 7 }, B = { x: 9, y: 17 };
      g.fillStyle(0x81d4fa); g.fillPoints([TL, CL, L], true); // left crown
      g.fillStyle(0xe1f5fe); g.fillPoints([TL, TR, CR, CL], true); // table
      g.fillStyle(0x4fc3f7); g.fillPoints([TR, R, CR], true); // right crown
      g.fillStyle(0x4fc3f7); g.fillPoints([L, CL, B], true); // left pavilion
      g.fillStyle(0xb3e5fc); g.fillPoints([CL, CR, B], true); // center pavilion
      g.fillStyle(0x0288d1); g.fillPoints([CR, R, B], true); // right pavilion (shade)
      g.lineStyle(1, 0x01579b, 1); g.strokePoints([TL, TR, R, B, L], true, true); // outline
      g.lineStyle(0.6, 0xffffff, 0.7); g.lineBetween(L.x, L.y, R.x, R.y); // girdle
      g.fillStyle(0xffffff, 1); g.fillPoints(burstPoints(6.5, 4, 2.4, 0.6, 4), true); // sparkle
    },
  },
  {
    key: TextureKeys.EnemyBullet,
    density: RENDER_SCALE,
    width: 10,
    height: 10,
    draw: (g) => {
      g.fillStyle(COLORS.enemyBullet);
      g.fillCircle(5, 5, 5);
    },
  },
  {
    key: TextureKeys.Spark,
    width: 3,
    height: 3,
    draw: (g) => {
      g.fillStyle(0xffffff);
      g.fillRect(0, 0, 3, 3);
    },
  },
  {
    // white so GameScene can tint it with the level's crescent color
    key: TextureKeys.MuzzleFlash,
    density: RENDER_SCALE,
    width: 32,
    height: 16,
    draw: (g) => {
      g.fillStyle(0xffffff, 0.25);
      g.fillEllipse(16, 8, 32, 16);
      g.fillStyle(0xffffff, 0.5);
      g.fillEllipse(16, 8, 22, 10);
      g.fillStyle(0xffffff, 1);
      g.fillEllipse(16, 8, 10, 5);
    },
  },
  {
    key: TextureKeys.Powerup,
    density: RENDER_SCALE,
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    draw: (g) => {
      itemBox(g, COLORS.powerup);
      // bullet: round tip + body + highlight + brass base
      g.fillStyle(0xffc107);
      g.fillCircle(10, 10, 4);
      g.fillRect(6, 10, 8, 10);
      g.fillStyle(0xfff59d);
      g.fillRect(7, 8, 2, 10);
      g.fillStyle(0xb8860b);
      g.fillRect(6, 19, 8, 3);
      // red up arrow
      g.fillStyle(0xff3d00);
      g.fillTriangle(15, 15, 25, 15, 20, 8);
      g.fillRect(18, 15, 4, 8);
    },
  },
  {
    key: TextureKeys.PowerupShield,
    density: RENDER_SCALE,
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    draw: (g) => {
      itemBox(g, COLORS.shield);
      g.fillStyle(0x1e88e5);
      g.fillPoints([{ x: 14, y: 4 }, { x: 23, y: 7 }, { x: 22, y: 15 }, { x: 14, y: 23 }, { x: 6, y: 15 }, { x: 5, y: 7 }], true);
      g.fillStyle(0x64b5f6);
      g.fillPoints([{ x: 14, y: 6 }, { x: 21, y: 8.5 }, { x: 20, y: 14.5 }, { x: 14, y: 21 }, { x: 8, y: 14.5 }, { x: 7, y: 8.5 }], true);
      g.fillStyle(0xffffff);
      g.fillPoints(starPoints(14, 13, 5, 2.2), true);
    },
  },
  {
    key: TextureKeys.PowerupHeal,
    density: RENDER_SCALE,
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    draw: (g) => {
      itemBox(g, COLORS.heal);
      g.fillStyle(0xffffff);
      g.fillRect(11, 6, 6, 16);
      g.fillRect(6, 11, 16, 6);
      g.fillStyle(COLORS.heal);
      g.fillRect(12.5, 7.5, 3, 13);
      g.fillRect(7.5, 12.5, 13, 3);
    },
  },
  {
    // ULT charge: purple box, white burst, pixel "ULT" plate (rects, not a font, so it stays crisp at 28px)
    key: TextureKeys.PowerupUlt,
    density: RENDER_SCALE,
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    draw: (g) => {
      g.fillStyle(0x2a1050, 1);
      g.fillRoundedRect(1, 1, 26, 26, 6);
      g.fillStyle(0xb388ff, 0.25);
      g.fillRoundedRect(3, 3, 22, 9, 4);
      g.lineStyle(2, 0xb388ff, 1);
      g.strokeRoundedRect(1, 1, 26, 26, 6);
      g.fillStyle(0xe1bee7, 0.55);
      g.fillPoints(burstPoints(14, 9, 7, 2, 4), true);
      g.fillStyle(0xffffff, 1);
      g.fillPoints(burstPoints(14, 9, 5, 1.5, 4), true);
      // plate
      g.fillStyle(0x4a148c, 1);
      g.fillRoundedRect(3, 15, 22, 10, 3);
      g.lineStyle(1, 0xffffff, 0.9);
      g.strokeRoundedRect(3.5, 15.5, 21, 9, 3);
      // U
      g.fillStyle(0xffffff, 1);
      g.fillRect(5, 17, 1.5, 6);
      g.fillRect(8.5, 17, 1.5, 6);
      g.fillRect(5, 21.5, 5, 1.5);
      // L
      g.fillRect(11.5, 17, 1.5, 6);
      g.fillRect(11.5, 21.5, 4, 1.5);
      // T
      g.fillRect(17, 17, 6, 1.5);
      g.fillRect(19.25, 17, 1.5, 6);
    },
  },
  {
    key: TextureKeys.BossA,
    density: RENDER_SCALE,
    width: 120,
    height: 64,
    draw: (g) => {
      g.fillStyle(0x8d6e63);
      g.fillTriangle(0, 10, 120, 10, 60, 64);
      g.fillStyle(0xef5350);
      g.fillRect(30, 0, 60, 22);
      g.fillStyle(0xffeb3b);
      g.fillCircle(60, 30, 8);
    },
  },
  {
    key: TextureKeys.BossB,
    density: RENDER_SCALE,
    width: 140,
    height: 80,
    draw: (g) => {
      g.fillStyle(0x455a64);
      g.fillRect(0, 10, 140, 56);
      g.fillStyle(0x26a69a);
      g.fillRect(10, 0, 30, 80);
      g.fillRect(100, 0, 30, 80);
      g.fillStyle(0xff1744);
      g.fillCircle(70, 38, 10);
    },
  },
  {
    key: TextureKeys.Starfield,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    draw: (g) => {
      for (let i = 0; i < STAR_COUNT; i += 1) {
        const size = Phaser.Math.Between(1, 2);
        g.fillStyle(0xffffff, Phaser.Math.FloatBetween(0.3, 1));
        g.fillRect(Phaser.Math.Between(0, GAME_WIDTH - 1), Phaser.Math.Between(0, GAME_HEIGHT - 1), size, size);
      }
    },
  },
];

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKeys.Boot);
  }

  /** Image sprites (app/public/assets/sprites, made by app/scripts/prepare-sprites.py). Same keys as drawn textures skip the drawing. */
  preload(): void {
    const base = 'assets/sprites/';
    this.load.image(TextureKeys.Player, `${base}player-dragon-0.png`);
    this.load.image(TextureKeys.PlayerF1, `${base}player-dragon-1.png`);
    this.load.image(TextureKeys.PlayerF2, `${base}player-dragon-2.png`);
    this.load.image(TextureKeys.PlayerF3, `${base}player-dragon-3.png`);
    this.load.image(TextureKeys.UltFlame, `${base}ult-dragon-flame.png`);
    // player shots: breath sprites under the old bolt / crescent keys (weapon look ids unchanged)
    this.load.image(TextureKeys.PlayerBullet, `${base}breath-early-1.png`);
    this.load.image(TextureKeys.PlayerBolt5, `${base}breath-early-6.png`);
    this.load.image(TextureKeys.PlayerBolt6, `${base}breath-early-7.png`);
    this.load.image(TextureKeys.PlayerBolt7, `${base}breath-early-8.png`);
    this.load.image(TextureKeys.Leaf, `${base}breath-leaf.png`); // Lv4-8 side shots (green leaf)
    this.load.image(TextureKeys.Crescent, `${base}breath-evo-3.png`); // Lv9-10, 3 lines
    this.load.image(TextureKeys.CrescentAmber, `${base}breath-evo-4.png`); // Lv11-12, 4 lines
    this.load.image(TextureKeys.CrescentOrange, `${base}breath-evo-5.png`); // Lv13, 5 lines
    this.load.image(TextureKeys.CrescentEmber, `${base}breath-evo-14.png`);
    this.load.image(TextureKeys.CrescentBlaze, `${base}breath-evo-15.png`);
    this.load.image(TextureKeys.CrescentInferno, `${base}breath-evo-16.png`);
    // Lv17-21: dragon-emblem capsules (design-assets/dragon-breath-level-04..08)
    this.load.image(TextureKeys.DragonBreath17, `${base}breath-dragon-17.png`);
    this.load.image(TextureKeys.DragonBreath18, `${base}breath-dragon-18.png`);
    this.load.image(TextureKeys.DragonBreath19, `${base}breath-dragon-19.png`);
    this.load.image(TextureKeys.DragonBreath20, `${base}breath-dragon-20.png`);
    this.load.image(TextureKeys.DragonBreath21, `${base}breath-dragon-21.png`);
    // Lv25+: violet wings fired with the Lv21 capsules (design-assets/mockup-lv22-skill/combo-A4.png)
    this.load.image(TextureKeys.WingL, `${base}breath-wing-l.png`);
    this.load.image(TextureKeys.WingR, `${base}breath-wing-r.png`);
    for (const name of UFO_SPRITES) this.load.image(spriteKey(name), `${base}enemy-ufo-${name}.png`);
    FACE_URLS.forEach((url, i) => this.load.image(`face-photo-${i + 1}`, url));
    if (BOSS_DRAGON_URL) this.load.image(TextureKeys.BossDragon, BOSS_DRAGON_URL);
    if (BOSS_DRAGON_URL && BOSS_BLOOD_URLS.length === BOSS_BLOOD_KEYS.length) {
      BOSS_BLOOD_KEYS.forEach((key, i) => this.load.image(key, BOSS_BLOOD_URLS[i]));
    }
    const screens = 'assets/screens/';
    this.load.image(TextureKeys.ScreenTitle, `${screens}title.jpg`);
    this.load.image(TextureKeys.ScreenShop, `${screens}shop.jpg`);
    this.load.image(TextureKeys.ScreenHofRank, `${screens}hof-rank.jpg`);
    this.load.image(TextureKeys.ScreenHofRecords, `${screens}hof-records.jpg`);
  }

  create(): void {
    for (const spec of TEXTURES) {
      if (this.textures.exists(spec.key)) continue;
      const d = spec.density ?? 1;
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      if (d !== 1) g.scaleCanvas(d, d); // every draw command (and line width) is scaled into the bigger texture
      spec.draw(g);
      g.generateTexture(spec.key, spec.width * d, spec.height * d);
      g.destroy();
    }
    for (const [key, kind, op] of UFO_TEXTURES) createUfoTexture(this.textures, key, kind, op);
    // photos that failed to load are skipped (Phaser logs the load error)
    bakeFaces(this, FACE_URLS.map((_, i) => `face-photo-${i + 1}`).filter((k) => this.textures.exists(k)));
    // the boss at death (T09 pieces): dragon + face blood 3 + 4, as the screen shows it at 0% hp
    if (this.textures.exists(TextureKeys.BossDragon) && this.textures.exists(TextureKeys.BossBlood4)) {
      const img = (key: string) => this.textures.get(key).getSourceImage() as CanvasImageSource & { width: number; height: number };
      const base = img(TextureKeys.BossDragon);
      if (this.textures.exists(TextureKeys.BossDragonDead)) this.textures.remove(TextureKeys.BossDragonDead);
      const tex = this.textures.createCanvas(TextureKeys.BossDragonDead, base.width, base.height);
      if (tex) {
        tex.context.drawImage(base, 0, 0);
        tex.context.drawImage(img(TextureKeys.BossBlood3), 0, 0);
        tex.context.drawImage(img(TextureKeys.BossBlood4), 0, 0);
        tex.refresh();
      }
    }
    if (!this.anims.exists(AnimKeys.DragonFly)) {
      this.anims.create({
        key: AnimKeys.DragonFly,
        frames: [TextureKeys.Player, TextureKeys.PlayerF1, TextureKeys.PlayerF2, TextureKeys.PlayerF3].map((key) => ({ key })),
        frameRate: 10,
        repeat: -1,
      });
    }
    // canvas text keeps the fallback font if a font arrives later: wait for them (at most 1.5s)
    const fonts = document.fonts
      ? Promise.all([
          document.fonts.load(`900 30px ${TITLE_FONT_FAMILY}`, 'SKY ADVENTURE START'),
          document.fonts.load(`800 24px ${HOF_FONT_FAMILY}`, HOF_FONT_TEXT), // the text picks the Hangul chunks to fetch
        ])
      : Promise.resolve();
    Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))])
      .catch(() => undefined)
      .finally(() => this.scene.start(SceneKeys.Title));
  }
}
