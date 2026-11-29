// Pure: must not import phaser.

export const PET = {
  offsetX: -24,
  offsetY: 10,
  /** lerp rate: pos += (slot - pos) * min(1, followPerSec * dt/1000) */
  followPerSec: 10,
  volleyIntervalMs: 1000,
  missileSpeed: 420, // px/s
  missileTurnRadPerSec: 5,
  missileDamage: 1.5,
  /** total launch spread of one volley */
  spreadDeg: 30,
} as const;

export interface Point {
  x: number;
  y: number;
}

/** Next pet position, eased toward the slot beside the player. */
export function petFollow(pet: Point, player: Point, dtMs: number): Point {
  const k = Math.min(1, (PET.followPerSec * Math.max(0, dtMs)) / 1000);
  const tx = player.x + PET.offsetX;
  const ty = player.y + PET.offsetY;
  return { x: pet.x + (tx - pet.x) * k, y: pet.y + (ty - pet.y) * k };
}

/** Launch angles (radians, -π/2 = up) for n missiles, evenly spread over PET.spreadDeg. */
export function petVolleyAngles(n: number): number[] {
  if (n <= 0) return [];
  if (n === 1) return [-Math.PI / 2];
  const spread = (PET.spreadDeg * Math.PI) / 180;
  return Array.from({ length: n }, (_, i) => -Math.PI / 2 - spread / 2 + (i * spread) / (n - 1));
}

/** Nearest candidate by squared distance (first one wins ties); null when empty. */
export function pickHomingTarget<T extends Point>(from: Point, candidates: readonly T[]): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const c of candidates) {
    const d = (c.x - from.x) ** 2 + (c.y - from.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}
