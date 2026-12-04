// Pure rules: must not import phaser.
import type { EnemyKind } from './difficulty';

/** Kinds that are physics sprites (mines are hazard zones, not ships). 'drone' is boss-summoned only (never in the random spawn table). */
export type ShipKind = Exclude<EnemyKind, 'mine'> | 'drone';

export const ENEMY_STATS: Record<ShipKind, { hpMul: number; speedMul: number }> = {
  normal: { hpMul: 1, speedMul: 1 },
  charger: { hpMul: 0.6, speedMul: 1.3 },
  sniper: { hpMul: 1.5, speedMul: 0 },
  defender: { hpMul: 3, speedMul: 0.45 },
  drone: { hpMul: 2, speedMul: 0 },
};

export function enemyHp(kind: ShipKind, baseHp: number): number {
  return Math.max(1, Math.round(baseHp * ENEMY_STATS[kind].hpMul));
}

export const CHARGER = { turnRadPerSec: 1.2, accel: 120, maxSpeedMul: 2.5, stopSteerAboveMarginPx: 30 } as const;

/** Turn `heading` toward `target` by at most `maxTurn` radians along the shortest direction. */
export function steerHeading(heading: number, target: number, maxTurn: number): number {
  const diff = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
  if (Math.abs(diff) <= maxTurn) return heading + diff;
  return heading + Math.sign(diff) * maxTurn;
}

export const DEFENDER = {
  baseShieldHits: 6,
  shieldDamageFactor: 0.5,
  exposedDamageFactor: 1.25,
  bulletSpeedMul: 0.55,
  fireIntervalMul: 1.3,
} as const;

export interface DefenderShield {
  up: boolean;
  hitsLeft: number;
}

export function createDefenderShield(pressure: number): DefenderShield {
  const p = Math.max(0, Number.isFinite(pressure) ? pressure : 0);
  return { up: true, hitsLeft: DEFENDER.baseShieldHits + Math.floor(p / 2) };
}

export function defenderHit(shield: DefenderShield, baseDamage = 1): { damage: number; shield: DefenderShield } {
  if (!shield.up) return { damage: baseDamage * DEFENDER.exposedDamageFactor, shield };
  const hitsLeft = shield.hitsLeft - 1;
  return { damage: baseDamage * DEFENDER.shieldDamageFactor, shield: { up: hitsLeft > 0, hitsLeft } };
}

/** Kinds the player can never damage (snipers are dodge-only). */
export function isInvulnerableKind(kind: ShipKind): boolean {
  return kind === 'sniper';
}
