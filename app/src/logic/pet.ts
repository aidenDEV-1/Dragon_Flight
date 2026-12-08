// Pure: must not import phaser.

export const PET = {
  // x1.4 with the bigger dragon
  offsetX: -34,
  offsetY: 14,
  /** second pet (pet evolution) sits on the other side */
  pet2OffsetX: 34,
  /** lerp rate: pos += (slot - pos) * min(1, followPerSec * dt/1000) */
  followPerSec: 10,
  volleyIntervalMs: 1000,
  /** second pet fires this long after the first so volleys alternate */
  pet2DelayMs: 500,
  shotSpeed: 600, // px/s
  shotDamage: 1.5,
  /** gap between parallel pet shots (px) */
  lineSpacing: 6,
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

/** x offsets of n parallel pet shots, symmetric around the pet (6px apart). */
export function petLineOffsets(n: number): number[] {
  if (n <= 0) return [];
  return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * PET.lineSpacing);
}
