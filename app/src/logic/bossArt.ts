// Dragon boss art (app/src/assets/boss/boss-dragon.png, made by prepare-sprites.py). Pure: must not import phaser.
import type { BossKind } from './boss';
import { pointInConvex, type Vec } from './playerHitbox';

export const BOSS_ART = {
  /** texture px (2x); prepare-sprites.py BOSS_TEX */
  textureWidth: 480,
  textureHeight: 448,
  /** the photo's mouth, texture px from the top (x is the centre) */
  mouthY: 364,
  /** on-screen width per boss: gunship 240, fortress 200 (height follows the ratio) */
  displayWidth: { A: 240, B: 200, W: 210 } as Record<BossKind, number>, // W: type filler (the waxball uses logic/waxball.ts)
  /** Arcade body in texture px: the box around the hit shape (T07: chest triangle + head circle), the broad phase for overlaps */
  body: { x: 105, y: 105, w: 270, h: 300 },
  /** hit shape in texture px: chest triangle (wide top, apex down) and the head circle (face + dragon head) */
  hitTriangle: [{ x: 110, y: 110 }, { x: 370, y: 110 }, { x: 240, y: 300 }],
  hitCircle: { x: 240, y: 322, r: 80 },
} as const;

/** shot / beam origin below the sprite centre for the old drawn bosses (gunship muzzle, fortress eye) */
export const FALLBACK_MOUTH_Y: Record<BossKind, number> = { A: 31, B: 0, W: 40 };

/** sprite scale for the dragon texture */
export function bossArtScale(kind: BossKind): number {
  return BOSS_ART.displayWidth[kind] / BOSS_ART.textureWidth;
}

/** world px from the sprite centre down to the mouth (dragon art) */
export function bossMouthOffsetY(kind: BossKind): number {
  return (BOSS_ART.mouthY - BOSS_ART.textureHeight / 2) * bossArtScale(kind);
}

export interface BossHitShape {
  triangle: Vec[];
  circle: { x: number; y: number; r: number };
}

/** the dragon's hit shape in world px for a boss sprite centred at (cx, cy) */
export function bossHitShape(kind: BossKind, cx: number, cy: number): BossHitShape {
  const k = bossArtScale(kind);
  const ox = cx - (BOSS_ART.textureWidth / 2) * k;
  const oy = cy - (BOSS_ART.textureHeight / 2) * k;
  const c = BOSS_ART.hitCircle;
  return {
    triangle: BOSS_ART.hitTriangle.map((p) => ({ x: ox + p.x * k, y: oy + p.y * k })),
    circle: { x: ox + c.x * k, y: oy + c.y * k, r: c.r * k },
  };
}

/** a bullet centre is a hit when it is in the head circle or the chest triangle */
export function pointInBossShape(shape: BossHitShape, px: number, py: number): boolean {
  const c = shape.circle;
  return Math.hypot(px - c.x, py - c.y) <= c.r || pointInConvex(shape.triangle, px, py);
}
