// Boss gore (adults only, requested): blood fountains and drops, face blood that builds up with damage, death pieces (T09).
// Pure: must not import phaser.

export const BLOOD = {
  perHit: 6,
  stageBurst: 40,
  maxAlive: 300,
  /** Phaser degrees: 270 = up; an 80° fan */
  angleMin: 230,
  angleMax: 310,
  speedMin: 120,
  speedMax: 260,
  stageSpeedMax: 380,
  gravityY: 600,
  lifespanMinMs: 500,
  lifespanMaxMs: 900,
  /** below 25% hp: one drop falls from the chin this often (dragon only) */
  dripEveryMs: 120,
  depth: 10, // above the boss (9); the player (10 too) is created earlier, sparks are 12
} as const;

/** face points in the dragon texture (480x448 px) */
export const FACE = { cx: 240, cy: 358, chinY: 397, mouthY: 364 } as const;

/** Codex fountain images (blood-fountain-1..4: hp 75 / 50 / 25 / death break), drawn bottom-centred at the hit */
export const FOUNTAIN = {
  textureSize: 362,
  /** burst point of the art: 645 / 724 from the top */
  originY: 0.89,
  /** world px width of the whole image for a bullet hit */
  hitWidth: 110,
  /** hp above 75%: the smallest fountain at 70% */
  cleanFactor: 0.7,
  stageUpWidth: 220,
  breakWidth: 340,
  /** bullet-hit fountains alive at once; the oldest is removed first */
  maxHitAlive: 4,
  growMs: 110,
  holdMs: 60,
  fadeMs: 180,
  bigFadeMs: 450,
  /** starts squashed to this vertical scale and grows up to 1 */
  startScaleY: 0.35,
  depth: 10,
} as const;

/** 0 = clean (> 75% hp), 1 (<= 75%), 2 (<= 50%), 3 (<= 25%) */
export function faceDamageStage(hp: number, maxHp: number): 0 | 1 | 2 | 3 {
  const r = maxHp > 0 ? hp / maxHp : 0;
  if (r > 0.75) return 0;
  if (r > 0.5) return 1;
  if (r > 0.25) return 2;
  return 3;
}

/**
 * Face blood overlays (0..3 = boss-dragon-blood-1..4) for an hp ratio: `lo` is drawn at full alpha (-1 = none)
 * and `hi` on top at alpha `t`, so the marks build up continuously: 100% clean -> 75% = overlay 0 -> 50% = 1 -> 25% = 2 -> 0% = 3.
 */
export function faceBlend(hp: number, maxHp: number): { lo: -1 | 0 | 1 | 2; hi: 0 | 1 | 2 | 3; t: number } {
  const f = maxHp > 0 ? Math.min(1, Math.max(0, hp / maxHp)) : 0;
  if (f >= 0.75) return { lo: -1, hi: 0, t: (1 - f) / 0.25 };
  if (f >= 0.5) return { lo: 0, hi: 1, t: (0.75 - f) / 0.25 };
  if (f >= 0.25) return { lo: 1, hi: 2, t: (0.5 - f) / 0.25 };
  return { lo: 2, hi: 3, t: (0.25 - f) / 0.25 };
}

/** which fountain image (0..2) and how wide for a bullet hit at a face stage */
export function hitFountain(stage: 0 | 1 | 2 | 3): { index: 0 | 1 | 2; width: number } {
  if (stage === 0) return { index: 0, width: FOUNTAIN.hitWidth * FOUNTAIN.cleanFactor };
  return { index: (stage - 1) as 0 | 1 | 2, width: FOUNTAIN.hitWidth };
}
