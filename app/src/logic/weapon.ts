// Pure rules: must not import phaser.

/** angleDeg: 0 = straight up, negative = to the left */
export interface ShotSpec {
  offsetX: number;
  angleDeg: number;
}

export interface WeaponSpec {
  intervalMs: number;
  shots: readonly ShotSpec[];
}

export const MIN_POWER_LEVEL = 1;
export const MAX_POWER_LEVEL = 5;
export const PLAYER_BULLET_SPEED = 600; // px/s
export const POWERUP_DROP_CHANCE = 0.12;

const shot = (offsetX: number, angleDeg: number): ShotSpec => ({ offsetX, angleDeg });

const WEAPON_TABLE: Readonly<Record<1 | 2 | 3 | 4 | 5, WeaponSpec>> = {
  1: { intervalMs: 250, shots: [shot(0, 0)] },
  2: { intervalMs: 250, shots: [shot(-8, 0), shot(8, 0)] },
  3: { intervalMs: 220, shots: [shot(0, -10), shot(0, 0), shot(0, 10)] },
  4: { intervalMs: 160, shots: [shot(0, -12), shot(0, 0), shot(0, 12)] },
  5: { intervalMs: 140, shots: [shot(0, -20), shot(0, -10), shot(0, 0), shot(0, 10), shot(0, 20)] },
};

function clampLevel(level: number): 1 | 2 | 3 | 4 | 5 {
  const n = Number.isFinite(level) ? Math.trunc(level) : MIN_POWER_LEVEL;
  return Math.min(MAX_POWER_LEVEL, Math.max(MIN_POWER_LEVEL, n)) as 1 | 2 | 3 | 4 | 5;
}

export function getWeaponSpec(level: number): WeaponSpec {
  return WEAPON_TABLE[clampLevel(level)];
}

export function nextPowerLevel(level: number): number {
  return Math.min(MAX_POWER_LEVEL, clampLevel(level) + 1);
}

/** random ∈ [0, 1) */
export function shouldDropPowerup(random: number): boolean {
  return random < POWERUP_DROP_CHANCE;
}
