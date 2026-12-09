// Pure: must not import phaser.
import type { ShipKind } from './enemyStats';

export const COIN = {
  normalChance: 0.3,
  /** charger, defender */
  eliteCount: 2,
  bossCount: 30,
  /** max-level P roll: one diamond worth this many coins */
  diamondValue: 5,
  fallSpeed: 90, // px/s
  magnetRadius: 60, // px
  magnetSpeed: 420, // px/s
  bossScatterVx: 140, // ± px/s
  bossScatterVyMin: -180,
  bossScatterVyMax: -60,
  bossGravity: 260, // px/s², scattered boss coins only
  /** scattered boss coins are pulled in from anywhere this long after the kill */
  bossAutoCollectDelayMs: 900,
} as const;

/** random ∈ [0,1). Snipers are immune (never killed in play), so they drop none. */
export function coinsForKill(kind: ShipKind, random: number): number {
  switch (kind) {
    case 'normal':
      return random < COIN.normalChance ? 1 : 0;
    case 'charger':
    case 'defender':
      return COIN.eliteCount;
    case 'sniper':
      return 0;
    case 'drone':
      return 1;
  }
}

/** Velocity toward the player when inside the magnet radius (or `force`d), else null. */
/** Shared by coins and powerups. */
export function coinMagnetVelocity(
  coin: { x: number; y: number },
  player: { x: number; y: number },
  force = false,
): { vx: number; vy: number } | null {
  const dx = player.x - coin.x;
  const dy = player.y - coin.y;
  const dist = Math.hypot(dx, dy);
  if (!force && dist > COIN.magnetRadius) return null;
  if (dist === 0) return { vx: 0, vy: 0 };
  return { vx: (dx / dist) * COIN.magnetSpeed, vy: (dy / dist) * COIN.magnetSpeed };
}
