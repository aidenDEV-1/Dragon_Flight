// Pure: must not import phaser.

export const PET = {
  offsetX: -24,
  offsetY: 10,
  /** second pet (pet evolution) sits on the other side */
  pet2OffsetX: 24,
  /** lerp rate: pos += (slot - pos) * min(1, followPerSec * dt/1000) */
  followPerSec: 10,
  volleyIntervalMs: 1000,
  /** second pet fires this long after the first so volleys alternate */
  pet2DelayMs: 500,
  shotSpeed: 600, // px/s
  shotDamage: 1.5,
  /** total spread of one aimed volley */
  spreadDeg: 16,
} as const;

export interface Point {
  x: number;
  y: number;
}

/** Next pet position, eased toward the slot beside the player. */
export function petFollow(pet: Point, player: Point, dtMs: number, offsetX: number = PET.offsetX): Point {
  const k = Math.min(1, (PET.followPerSec * Math.max(0, dtMs)) / 1000);
  const tx = player.x + offsetX;
  const ty = player.y + PET.offsetY;
  return { x: pet.x + (tx - pet.x) * k, y: pet.y + (ty - pet.y) * k };
}

/** n shot angles (radians) fanned around `aim` over PET.spreadDeg. */
export function petAimAngles(n: number, aim: number): number[] {
  if (n <= 0) return [];
  if (n === 1) return [aim];
  const spread = (PET.spreadDeg * Math.PI) / 180;
  return Array.from({ length: n }, (_, i) => aim - spread / 2 + (i * spread) / (n - 1));
}

/** Nearest candidate by squared distance (first one wins ties); null when empty. */
export function pickPetTarget<T extends Point>(from: Point, candidates: readonly T[]): T | null {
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
