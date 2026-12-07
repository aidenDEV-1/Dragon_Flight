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
  shieldHits: 3,
  bodyHits: 1,
  /** from this spawn pressure on, the body takes 2 hits and fires 5 at once when the shield breaks */
  toughPressure: 4.0,
  toughBodyHits: 2,
  /** attack (T02): charge time before each volley; shorter once the shield is gone */
  chargeMs: 1800,
  rageChargeMs: 1100,
  shots: 3,
  rageShots: 5,
  spreadDeg: 20,
  bulletSpeedMul: 1.1,
} as const;

export interface DefenderShield {
  up: boolean;
  /** shield blocks left (3 → 0) */
  hitsLeft: number;
  /** body hits left once the shield is gone (1 → 0; 2 → 0 for tough defenders) */
  bodyHitsLeft: number;
  /** last counted volley; hits from the same volley count once */
  lastVolleyId: number | null;
}

/** pressure = difficulty at spawn: from DEFENDER.toughPressure on the body takes 2 hits. */
export function createDefenderShield(pressure = 0): DefenderShield {
  const bodyHits = pressure >= DEFENDER.toughPressure ? DEFENDER.toughBodyHits : DEFENDER.bodyHits;
  return { up: true, hitsLeft: DEFENDER.shieldHits, bodyHitsLeft: bodyHits, lastVolleyId: null };
}

/** Shield just broke: tough defenders (2 body hits left) fire their 5-way volley right away; others charge 1.1s as before. */
export function defenderFireAtOnBreak(nowMs: number, nextFireAtMs: number, bodyHitsLeft: number): number {
  return bodyHitsLeft >= DEFENDER.toughBodyHits ? nowMs : Math.min(nextFireAtMs, nowMs + DEFENDER.rageChargeMs);
}

export interface DefenderHitResult {
  shield: DefenderShield;
  /** false when this volley was already counted */
  counted: boolean;
  shieldBroke: boolean;
  dead: boolean;
}

/**
 * One volley = one hit, whatever the weapon (lines, piercing, beams). volleyId undefined = always a new volley
 * (direct calls in tests). The shield blocks 3 volleys; afterwards the body dies after bodyHitsLeft hits (1, or 2 when tough).
 */
export function defenderVolleyHit(shield: DefenderShield, volleyId?: number): DefenderHitResult {
  if (volleyId !== undefined && shield.lastVolleyId === volleyId) return { shield, counted: false, shieldBroke: false, dead: false };
  const lastVolleyId = volleyId ?? null;
  if (shield.up) {
    const hitsLeft = shield.hitsLeft - 1;
    const up = hitsLeft > 0;
    return { shield: { ...shield, up, hitsLeft, lastVolleyId }, counted: true, shieldBroke: !up, dead: false };
  }
  const bodyHitsLeft = shield.bodyHitsLeft - 1;
  return { shield: { ...shield, bodyHitsLeft, lastVolleyId }, counted: true, shieldBroke: false, dead: bodyHitsLeft <= 0 };
}

/** Ring opacity for the remaining shield blocks: 3 → 0.9, 2 → ~0.68, 1 → ~0.47; 0 = no ring. */
export function defenderRingAlpha(hitsLeft: number): number {
  if (hitsLeft <= 0) return 0;
  return 0.25 + (0.65 * Math.min(hitsLeft, DEFENDER.shieldHits)) / DEFENDER.shieldHits;
}

/** n angles fanned around `aim` over spreadDeg (n = 1 → [aim]). */
export function fanAngles(n: number, aim: number, spreadDeg: number): number[] {
  if (n <= 0) return [];
  if (n === 1) return [aim];
  const spread = (spreadDeg * Math.PI) / 180;
  return Array.from({ length: n }, (_, i) => aim - spread / 2 + (i * spread) / (n - 1));
}

/** 0 → 1 while a defender charges toward nextFireAtMs (chargeMs long). */
export function defenderChargeProgress(nowMs: number, nextFireAtMs: number, chargeMs: number): number {
  if (!Number.isFinite(nextFireAtMs) || chargeMs <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - (nextFireAtMs - nowMs) / chargeMs));
}

/** Kinds the player can never damage (snipers are dodge-only). */
export function isInvulnerableKind(kind: ShipKind): boolean {
  return kind === 'sniper';
}
