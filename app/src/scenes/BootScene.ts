import Phaser from 'phaser';
import { RENDER_SCALE } from '../logic/artScale';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { AnimKeys, SceneKeys, TextureKeys } from '../config/keys';
import { defenderRingAlpha } from '../logic/enemyStats';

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

/** Rectangular light beam (beam evolution): soft outer glow, bright inner band, white core. */
function beamTexture(key: string, w: number): TextureSpec {
  const h = 40;
  const band = Math.max(2, Math.round(w / 2));
  return {
    key,
    width: w,
    height: h,
    density: RENDER_SCALE,
    draw: (g) => {
      g.fillStyle(COLORS.beam, 0.35);
      g.fillRect(0, 0, w, h);
      g.fillStyle(0x80d8ff, 1);
      g.fillRect((w - band) / 2, 0, band, h);
      g.fillStyle(0xffffff, 1);
      g.fillRect(w / 2 - 1, 0, 2, h);
    },
  };
}

/** Defender: steel body with a red core; the grey shield ring fades as blocks are used (ringAlpha 0 = broken). */
function defenderTexture(key: string, ringAlpha: number): TextureSpec {
  return {
    key,
    width: 40,
    height: 34,
    density: RENDER_SCALE,
    draw: (g) => {
      g.fillStyle(COLORS.defender);
      g.fillRect(8, 8, 24, 18);
      g.fillStyle(COLORS.defenderCore);
      g.fillRect(16, 12, 8, 10);
      if (ringAlpha > 0) {
        g.lineStyle(3, COLORS.defenderShield, ringAlpha);
        g.strokeEllipse(20, 17, 36, 30);
      }
    },
  };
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
    key: TextureKeys.Enemy,
    density: RENDER_SCALE,
    width: 32,
    height: 28,
    draw: (g) => {
      g.fillStyle(COLORS.enemy);
      g.fillTriangle(0, 0, 32, 0, 16, 28);
      g.fillStyle(COLORS.enemyCore);
      g.fillCircle(16, 9, 4);
    },
  },
  {
    key: TextureKeys.EnemyCharger,
    density: RENDER_SCALE,
    width: 24,
    height: 24,
    draw: (g) => {
      g.fillStyle(COLORS.charger);
      g.fillTriangle(12, 24, 0, 0, 24, 0);
      g.fillStyle(0xffffff);
      g.fillTriangle(12, 16, 8, 4, 16, 4);
    },
  },
  {
    // barrel points down; rotate by (aim - π/2) to point at the aim direction
    key: TextureKeys.EnemySniper,
    density: RENDER_SCALE,
    width: 28,
    height: 28,
    draw: (g) => {
      g.fillStyle(0x26a69a);
      g.fillCircle(14, 14, 11);
      g.fillStyle(0xffffff);
      g.fillRect(12, 14, 4, 14);
    },
  },
  {
    // fortress drone: small lime hexagon, barrel points down (rotate by aim - π/2)
    key: TextureKeys.EnemyDrone,
    density: RENDER_SCALE,
    width: 18,
    height: 18,
    draw: (g) => {
      const hex = (r: number) =>
        Array.from({ length: 6 }, (_, i) => {
          const a = -Math.PI / 2 + (i * Math.PI) / 3;
          return { x: 9 + Math.cos(a) * r, y: 8 + Math.sin(a) * r };
        });
      g.fillStyle(0x33691e);
      g.fillPoints(hex(7.5), true);
      g.fillStyle(0x76ff03);
      g.fillPoints(hex(5), true);
      g.fillStyle(0xf1f8e9);
      g.fillRect(7.5, 10, 3, 8);
      g.fillStyle(0xffffff);
      g.fillCircle(9, 8, 2);
    },
  },
  {
    // drone shot: slightly larger lime orb so players know a drone fired it (violet is the player's breath)
    key: TextureKeys.EnemyBulletDrone,
    density: RENDER_SCALE,
    width: 12,
    height: 12,
    draw: (g) => {
      g.fillStyle(0x76ff03, 0.35);
      g.fillCircle(6, 6, 6);
      g.fillStyle(0x76ff03);
      g.fillCircle(6, 6, 4.5);
      g.fillStyle(0xffffff);
      g.fillCircle(6, 6, 2);
    },
  },
  defenderTexture(TextureKeys.EnemyDefender, defenderRingAlpha(3)),
  defenderTexture(TextureKeys.EnemyDefenderS2, defenderRingAlpha(2)),
  defenderTexture(TextureKeys.EnemyDefenderS1, defenderRingAlpha(1)),
  defenderTexture(TextureKeys.EnemyDefenderBroken, 0), // same size: swapping keeps the body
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
    // nose points down; rotate by (heading - π/2)
    key: TextureKeys.EnemyMissile,
    density: RENDER_SCALE,
    width: 10,
    height: 18,
    draw: (g) => {
      g.fillStyle(0xff7043);
      g.fillTriangle(5, 18, 0, 4, 10, 4);
      g.fillStyle(0xffffff);
      g.fillRect(3, 0, 4, 5);
    },
  },
  beamTexture(TextureKeys.Beam8, 8),
  beamTexture(TextureKeys.Beam11, 11),
  beamTexture(TextureKeys.Beam14, 14),
  {
    key: TextureKeys.Pet,
    density: RENDER_SCALE,
    width: 14,
    height: 14,
    draw: (g) => {
      g.fillStyle(COLORS.pet);
      g.fillCircle(7, 7, 7);
      g.fillStyle(0xffffff);
      g.fillCircle(7, 5, 2);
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
    // pet shot: slim cyan bolt pointing up; rotate by (angle + π/2)
    key: TextureKeys.PetShot,
    density: RENDER_SCALE,
    width: 6,
    height: 14,
    draw: (g) => {
      g.fillStyle(COLORS.pet, 1);
      g.fillRect(1, 0, 4, 14);
      g.fillStyle(0xffffff, 0.9);
      g.fillRect(2.5, 1, 1, 12);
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
    if (!this.anims.exists(AnimKeys.DragonFly)) {
      this.anims.create({
        key: AnimKeys.DragonFly,
        frames: [TextureKeys.Player, TextureKeys.PlayerF1, TextureKeys.PlayerF2, TextureKeys.PlayerF3].map((key) => ({ key })),
        frameRate: 10,
        repeat: -1,
      });
    }
    this.scene.start(SceneKeys.Title);
  }
}
