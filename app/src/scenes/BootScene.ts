import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SceneKeys, TextureKeys } from '../config/keys';

type Draw = (g: Phaser.GameObjects.Graphics) => void;

interface TextureSpec {
  key: string;
  width: number;
  height: number;
  draw: Draw;
}

const STAR_COUNT = 120;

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

/** Upward-bulging crescent (Lv9+): outer arc, then the inner arc back, filled as one path. */
function crescentTexture(key: string, w: number, color: number): TextureSpec {
  const r = w / 2;
  return {
    key,
    width: w,
    height: 10,
    draw: (g) => {
      g.fillStyle(color);
      g.beginPath();
      g.arc(r, 10, r, Math.PI, Math.PI * 2, false);
      g.arc(r, 12, r - 3, Math.PI * 2, Math.PI, true);
      g.closePath();
      g.fillPath();
      g.lineStyle(1, 0xffffff, 0.6);
      g.beginPath();
      g.arc(r, 10, r - 0.5, Math.PI, Math.PI * 2, false);
      g.strokePath();
    },
  };
}

const TEXTURES: TextureSpec[] = [
  {
    key: TextureKeys.Player,
    width: 32,
    height: 32,
    draw: (g) => {
      g.fillStyle(COLORS.player);
      g.fillTriangle(16, 0, 32, 32, 0, 32);
      g.fillStyle(0xffffff);
      g.fillRect(14, 12, 4, 10);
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
    width: 4,
    height: 14,
    draw: (g) => {
      g.fillStyle(COLORS.playerBullet);
      g.fillRect(0, 0, 4, 14);
    },
  },
  boltTexture(TextureKeys.PlayerBolt5, 5),
  boltTexture(TextureKeys.PlayerBolt6, 6),
  boltTexture(TextureKeys.PlayerBolt7, 7),
  crescentTexture(TextureKeys.Crescent, 14, COLORS.crescent),
  crescentTexture(TextureKeys.CrescentSky, 16, COLORS.crescentSky),
  crescentTexture(TextureKeys.CrescentViolet, 18, COLORS.crescentViolet),
  crescentTexture(TextureKeys.CrescentGold, 20, COLORS.crescentGold),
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
    width: 12,
    height: 12,
    draw: (g) => {
      g.fillStyle(COLORS.coin);
      g.fillCircle(6, 6, 6);
      g.fillStyle(0xfff8e1);
      g.fillRect(5, 3, 2, 6);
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
    key: TextureKeys.Powerup,
    width: 20,
    height: 20,
    draw: (g) => {
      g.fillStyle(COLORS.powerup);
      g.fillCircle(10, 10, 10);
      g.fillStyle(0xffffff);
      g.fillTriangle(10, 3, 16, 10, 10, 17);
      g.fillTriangle(10, 3, 4, 10, 10, 17);
    },
  },
  {
    key: TextureKeys.PowerupShield,
    width: 20,
    height: 20,
    draw: (g) => {
      g.fillStyle(COLORS.shield);
      g.fillCircle(10, 10, 10);
      g.lineStyle(2, 0xffffff);
      g.strokeCircle(10, 10, 6);
    },
  },
  {
    key: TextureKeys.PowerupHeal,
    width: 20,
    height: 20,
    draw: (g) => {
      g.fillStyle(COLORS.heal);
      g.fillCircle(10, 10, 10);
      g.fillStyle(0xffffff);
      g.fillRect(8, 4, 4, 12);
      g.fillRect(4, 8, 12, 4);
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
