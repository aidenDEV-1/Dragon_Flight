// Boss gore (adults only, requested): blood sprays from the hit and the face, face blood that builds up with damage, death pieces.
// Pure: must not import phaser.

/**
 * Blood spray (2026-12-10-boss-gore-spray): streaks fly out fast to the sides and down (Phaser degrees: 0 = right,
 * 90 = down), from the bullet hit and from the face on every hit. The amount does not depend on hp: the face shows the damage.
 */
export const SPRAY = {
  angleMin: -10,
  angleMax: 190,
  /** streaks at the bullet hit */
  hitDrops: 16,
  /** streaks from the face per spurt */
  faceDrops: 16,
  /** the face spurts at most this often (rapid fire: a steady gush, not one spurt per bullet) */
  faceEveryMs: 70,
  speedMin: 260,
  speedMax: 620,
  gravityY: 380,
  lifespanMinMs: 280,
  lifespanMaxMs: 560,
  /** world scale of the blood-streak texture (12x5 world px at 1) at birth and death */
  scaleStart: 1,
  scaleEnd: 0.4,
  maxAlive: 420,
  /** stage up (75/50/25%) and death: all round (0..360) */
  burstSpeedMax: 760,
  stageDrops: 70,
  burstMaxAlive: 260,
  depth: 10, // above the boss (9); the player (10 too) is created earlier, sparks are 12
} as const;

/** under 25% hp: one round drop falls from the chin this often (dragon only) */
export const DRIP = {
  everyMs: 120,
  angleMin: 85,
  angleMax: 95,
  speedMin: 20,
  speedMax: 60,
  gravityY: 600,
  lifespanMinMs: 600,
  lifespanMaxMs: 900,
} as const;

/** a particle's rotation (degrees) for its velocity: the streak texture points along +x */
export function sprayAngle(vx: number, vy: number): number {
  return (Math.atan2(vy, vx) * 180) / Math.PI;
}

/** face points in the dragon texture (480x448 px) */
export const FACE = { cx: 240, cy: 358, chinY: 397, mouthY: 364 } as const;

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

export interface BossPiece {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** dragon texture (480x448) cut into limbs: wings at the top corners, claws at the bottom corners, torso, head */
export const DRAGON_PIECES: BossPiece[] = [
  { name: 'wingL', x: 0, y: 0, w: 170, h: 250 },
  { name: 'wingR', x: 310, y: 0, w: 170, h: 250 },
  { name: 'torso', x: 170, y: 0, w: 140, h: 240 },
  { name: 'clawL', x: 0, y: 250, w: 165, h: 198 },
  { name: 'clawR', x: 315, y: 250, w: 165, h: 198 },
  { name: 'head', x: 165, y: 240, w: 150, h: 208 },
];

/** drawn boss: 2x2 grid of its texture */
export function gridPieces(w: number, h: number): BossPiece[] {
  const hw = Math.floor(w / 2);
  const hh = Math.floor(h / 2);
  return [
    { name: 'q0', x: 0, y: 0, w: hw, h: hh },
    { name: 'q1', x: hw, y: 0, w: w - hw, h: hh },
    { name: 'q2', x: 0, y: hh, w: hw, h: h - hh },
    { name: 'q3', x: hw, y: hh, w: w - hw, h: h - hh },
  ];
}

export const SHATTER = {
  speedMin: 180,
  speedMax: 320,
  /** extra upward kick so pieces arc before falling */
  liftY: 160,
  gravityY: 700,
  spinMinDeg: 180,
  spinMaxDeg: 540,
  lifeMs: 1100,
  fadeFromMs: 500,
  bloodCenter: 120,
  bloodPerPiece: 14,
  depth: 9,
} as const;

/**
 * Launch for a piece whose centre is (dx, dy) texture px from the texture centre: away from the centre
 * (straight up when it is the centre), plus a lift. rand() in [0, 1) is called 3 times (speed, spin sign, spin size).
 */
export function pieceLaunch(dx: number, dy: number, rand: () => number): { vx: number; vy: number; spinDeg: number } {
  const len = Math.hypot(dx, dy);
  const ux = len > 0 ? dx / len : 0;
  const uy = len > 0 ? dy / len : -1;
  const speed = SHATTER.speedMin + rand() * (SHATTER.speedMax - SHATTER.speedMin);
  const sign = rand() < 0.5 ? -1 : 1;
  const spinDeg = sign * (SHATTER.spinMinDeg + rand() * (SHATTER.spinMaxDeg - SHATTER.spinMinDeg));
  return { vx: ux * speed, vy: uy * speed - SHATTER.liftY, spinDeg };
}
