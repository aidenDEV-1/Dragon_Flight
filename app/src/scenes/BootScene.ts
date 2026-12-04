import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SceneKeys, TextureKeys } from '../config/keys';
import { CRESCENT_GEOM, CRESCENT_STYLES, CRESCENT_TEXTURE, type CrescentStyle } from '../config/crescent';

type Draw = (g: Phaser.GameObjects.Graphics) => void;

interface TextureSpec {
  key: string;
  width: number;
  height: number;
  draw: Draw;
}

const STAR_COUNT = 120;

/** Rectangular light beam (beam evolution): soft outer glow, bright inner band, white core. */
function beamTexture(key: string, w: number): TextureSpec {
  const h = 40;
  const band = Math.max(2, Math.round(w / 2));
  return {
    key,
    width: w,
    height: h,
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

/** Thicker straight bolt (Lv6-8). */
function boltTexture(key: string, w: number): TextureSpec {
  return {
    key,
    width: w,
    height: 14,
    draw: (g) => {
      g.fillStyle(COLORS.playerBullet);
      g.fillRect(0, 0, w, 14);
      g.fillStyle(0xffffff, 0.8);
      g.fillRect(Math.floor(w / 2), 2, 1, 10); // bright core line
    },
  };
}

/**
 * Pointed lune path: outer circle from the left tip (150°) clockwise over the top to the right tip (390° = 30°),
 * then the inner circle (centre d lower) from the right tip (330°) anticlockwise over its top to the left tip (210°).
 * These angles only meet at the tips when r === d (CRESCENT_GEOM); recompute them if the geometry changes.
 */
function lunePath(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, d: number): void {
  g.beginPath();
  g.arc(cx, cy, r, (5 * Math.PI) / 6, (13 * Math.PI) / 6, false);
  g.arc(cx, cy + d, r, (11 * Math.PI) / 6, (7 * Math.PI) / 6, true);
  g.closePath();
}

/** Thick crescent (Lv9+) with a baked glow; the glow lives in the pad, outside the 14x11 hitbox. */
function crescentTexture(key: string, style: CrescentStyle): TextureSpec {
  const { radius: r, offset: d, pad } = CRESCENT_GEOM;
  const cx = CRESCENT_TEXTURE.width / 2;
  const cy = pad + r;
  return {
    key,
    width: CRESCENT_TEXTURE.width,
    height: CRESCENT_TEXTURE.height,
    draw: (g) => {
      for (const [w, a] of style.glow) {
        g.lineStyle(w, style.color, a);
        lunePath(g, cx, cy, r, d);
        g.strokePath();
      }
      g.fillStyle(style.color, 1);
      lunePath(g, cx, cy, r, d);
      g.fillPath();
      g.lineStyle(style.rim.width, 0xffffff, style.rim.alpha);
      g.beginPath();
      g.arc(cx, cy, r - 0.8, Math.PI * 1.2, Math.PI * 1.8, false);
      g.strokePath();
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
    key: TextureKeys.Player,
    width: 64,
    height: 64,
    draw: (g) => {
      // Original night-dragon silhouette: broad wings, horned head, and a tapered tail.
      g.fillStyle(0x111827, 1);
      g.fillPoints([{ x: 30, y: 28 }, { x: 5, y: 15 }, { x: 0, y: 21 }, { x: 18, y: 36 }, { x: 25, y: 45 }, { x: 32, y: 52 }, { x: 39, y: 45 }, { x: 46, y: 36 }, { x: 64, y: 21 }, { x: 59, y: 15 }, { x: 34, y: 28 }], true);
      g.fillStyle(0x1f2937, 1);
      g.fillTriangle(32, 8, 20, 30, 44, 30);
      g.fillTriangle(32, 24, 26, 56, 38, 56);
      g.fillStyle(0x374151, 1);
      g.fillTriangle(32, 42, 28, 63, 36, 63);
      // wing membrane ribs
      g.lineStyle(2, 0x4b5563, 0.9);
      g.lineBetween(28, 30, 7, 19);
      g.lineBetween(27, 34, 14, 34);
      g.lineBetween(36, 30, 57, 19);
      g.lineBetween(37, 34, 50, 34);
      // horns, eyes, and a small violet breath core
      g.fillStyle(0x9ca3af, 1);
      g.fillTriangle(24, 17, 26, 5, 30, 18);
      g.fillTriangle(40, 17, 38, 5, 34, 18);
      g.fillStyle(0xd9f99d, 1);
      g.fillEllipse(27, 22, 7, 10);
      g.fillEllipse(37, 22, 7, 10);
      g.fillStyle(0x111827, 1);
      g.fillRect(26, 20, 2, 7);
      g.fillRect(36, 20, 2, 7);
      g.fillStyle(0xd946ef, 0.8);
      g.fillCircle(32, 30, 4);
      g.lineStyle(1, 0xffffff, 0.45);
      g.strokeCircle(32, 30, 5);
    },
  },
  {
    key: TextureKeys.Enemy,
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
    // fortress drone: small magenta hexagon, barrel points down (rotate by aim - π/2)
    key: TextureKeys.EnemyDrone,
    width: 18,
    height: 18,
    draw: (g) => {
      const hex = (r: number) =>
        Array.from({ length: 6 }, (_, i) => {
          const a = -Math.PI / 2 + (i * Math.PI) / 3;
          return { x: 9 + Math.cos(a) * r, y: 8 + Math.sin(a) * r };
        });
      g.fillStyle(0x4a148c);
      g.fillPoints(hex(7.5), true);
      g.fillStyle(0xe040fb);
      g.fillPoints(hex(5), true);
      g.fillStyle(0xf3e5f5);
      g.fillRect(7.5, 10, 3, 8);
      g.fillStyle(0xffffff);
      g.fillCircle(9, 8, 2);
    },
  },
  {
    // drone shot: slightly larger magenta orb so players know a drone fired it
    key: TextureKeys.EnemyBulletDrone,
    width: 12,
    height: 12,
    draw: (g) => {
      g.fillStyle(0xe040fb, 0.35);
      g.fillCircle(6, 6, 6);
      g.fillStyle(0xe040fb);
      g.fillCircle(6, 6, 4.5);
      g.fillStyle(0xffffff);
      g.fillCircle(6, 6, 2);
    },
  },
  {
    key: TextureKeys.EnemyDefender,
    width: 40,
    height: 34,
    draw: (g) => {
      g.fillStyle(COLORS.defender);
      g.fillRect(8, 8, 24, 18);
      g.lineStyle(3, COLORS.shield, 0.9);
      g.strokeEllipse(20, 17, 36, 30);
    },
  },
  {
    // same size as EnemyDefender so swapping textures keeps the body size
    key: TextureKeys.EnemyDefenderBroken,
    width: 40,
    height: 34,
    draw: (g) => {
      g.fillStyle(COLORS.defender);
      g.fillRect(8, 8, 24, 18);
    },
  },
  {
    key: TextureKeys.EnemyBulletLarge,
    width: 20,
    height: 20,
    draw: (g) => {
      g.fillStyle(0xce93d8);
      g.fillCircle(10, 10, 9);
      g.fillStyle(0xffffff, 0.7);
      g.fillCircle(10, 10, 4);
    },
  },
  {
    // nose points down; rotate by (heading - π/2)
    key: TextureKeys.EnemyMissile,
    width: 10,
    height: 18,
    draw: (g) => {
      g.fillStyle(0xff7043);
      g.fillTriangle(5, 18, 0, 4, 10, 4);
      g.fillStyle(0xffffff);
      g.fillRect(3, 0, 4, 5);
    },
  },
  {
    key: TextureKeys.PlayerBullet,
    width: 28,
    height: 42,
    draw: (g) => {
      // Dragon breath orb: the tail trails behind the upward-moving projectile.
      g.lineStyle(5, COLORS.dragonAttackGlow, 0.22);
      g.lineBetween(7, 39, 12, 17);
      g.lineBetween(14, 41, 14, 16);
      g.lineStyle(2, 0xd8b4fe, 0.72);
      g.lineBetween(8, 38, 13, 17);
      g.lineBetween(19, 38, 15, 17);
      g.fillStyle(COLORS.dragonAttackGlow, 0.45);
      g.fillCircle(14, 16, 12);
      g.fillStyle(COLORS.dragonAttack, 1);
      g.fillCircle(14, 16, 8);
      g.fillStyle(0xf5d0fe, 0.9);
      g.fillCircle(11, 13, 3);
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(10, 12, 1.5);
    },
  },
  boltTexture(TextureKeys.PlayerBolt5, 5),
  boltTexture(TextureKeys.PlayerBolt6, 6),
  boltTexture(TextureKeys.PlayerBolt7, 7),
  beamTexture(TextureKeys.Beam8, 8),
  beamTexture(TextureKeys.Beam11, 11),
  beamTexture(TextureKeys.Beam14, 14),
  crescentTexture(TextureKeys.Crescent, CRESCENT_STYLES.crescent),
  crescentTexture(TextureKeys.CrescentAmber, CRESCENT_STYLES.crescentAmber),
  crescentTexture(TextureKeys.CrescentOrange, CRESCENT_STYLES.crescentOrange),
  crescentTexture(TextureKeys.CrescentEmber, CRESCENT_STYLES.crescentEmber),
  crescentTexture(TextureKeys.CrescentBlaze, CRESCENT_STYLES.crescentBlaze),
  crescentTexture(TextureKeys.CrescentInferno, CRESCENT_STYLES.crescentInferno),
  {
    key: TextureKeys.Pet,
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
    // nose points up; rotate by (heading + π/2)
    key: TextureKeys.PetMissile,
    width: 6,
    height: 12,
    draw: (g) => {
      g.fillStyle(COLORS.pet);
      g.fillTriangle(3, 0, 6, 8, 0, 8);
      g.fillStyle(0xffffff);
      g.fillRect(2, 8, 2, 4);
    },
  },
  {
    key: TextureKeys.EnemyBullet,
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

  create(): void {
    for (const spec of TEXTURES) {
      if (this.textures.exists(spec.key)) continue;
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      spec.draw(g);
      g.generateTexture(spec.key, spec.width, spec.height);
      g.destroy();
    }
    this.scene.start(SceneKeys.Title);
  }
}
