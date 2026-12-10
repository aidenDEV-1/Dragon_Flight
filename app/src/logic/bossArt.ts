// Dragon boss art (app/src/assets/boss/boss-dragon.png, made by prepare-sprites.py). Pure: must not import phaser.
import type { BossKind } from './boss';

export const BOSS_ART = {
  /** texture px (2x); prepare-sprites.py BOSS_TEX */
  textureWidth: 480,
  textureHeight: 448,
  /** the photo's mouth, texture px from the top (x is the centre) */
  mouthY: 364,
  /** on-screen width per boss: gunship 240, fortress 200 (height follows the ratio) */
  displayWidth: { A: 240, B: 200 } as Record<BossKind, number>,
  /** Arcade body in texture px: the box around the hit shape (T07: chest triangle + head circle), the broad phase for overlaps */
  body: { x: 105, y: 105, w: 270, h: 300 },
} as const;

/** shot / beam origin below the sprite centre for the old drawn bosses (gunship muzzle, fortress eye) */
export const FALLBACK_MOUTH_Y: Record<BossKind, number> = { A: 31, B: 0 };

/** sprite scale for the dragon texture */
export function bossArtScale(kind: BossKind): number {
  return BOSS_ART.displayWidth[kind] / BOSS_ART.textureWidth;
}

/** world px from the sprite centre down to the mouth (dragon art) */
export function bossMouthOffsetY(kind: BossKind): number {
  return (BOSS_ART.mouthY - BOSS_ART.textureHeight / 2) * bossArtScale(kind);
}
