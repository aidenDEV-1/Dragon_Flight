// Pure rules: must not import phaser.
import { type EnemyKind, NEXT_BOSS_DELAY_MS } from './difficulty';

/** Kinds that are physics sprites (mines are hazard zones, not ships). 'drone' is boss-summoned only (never in the random spawn table). */
export type ShipKind = Exclude<EnemyKind, 'mine'> | 'drone';

/** maxHp: optional HP ceiling (charger: never tougher than 2 hits of 1 damage) */
export const ENEMY_STATS: Record<ShipKind, { hpMul: number; speedMul: number; maxHp?: number }> = {
  normal: { hpMul: 1, speedMul: 1 },
  charger: { hpMul: 0.6, speedMul: 1.3, maxHp: 2 },
  sniper: { hpMul: 1.5, speedMul: 0 },
  defender: { hpMul: 3, speedMul: 0.45 },
  drone: { hpMul: 2, speedMul: 0 },
};

export function enemyHp(kind: ShipKind, baseHp: number): number {
  const s = ENEMY_STATS[kind];
  return Math.min(s.maxHp ?? Infinity, Math.max(1, Math.round(baseHp * s.hpMul)));
}

/** Normal-type HP by boss stage (user schedule), not by pressure. */
export const NORMAL_HP = {
  beforeFirstBoss: 1,
  untilSecondBoss: 2,
  fromSecondBoss: 3,
  /** from this long before the 3rd boss (= 20s after the 2nd boss kill) on, and for the rest of the run */
  late: 4,
  lateLeadMs: 20_000,
} as const;

/**
 * 1 before the 1st boss appears → 2 from the 1st boss until the 2nd appears → 3 from the 2nd boss
 * → 4 from 20s before the 3rd boss (the next boss comes NEXT_BOSS_DELAY_MS after a kill) onward.
 */
export function normalEnemyHp(bossesDefeated: number, bossAlive: boolean, sinceBossKillMs: number): number {
  if (bossesDefeated <= 0) return bossAlive ? NORMAL_HP.untilSecondBoss : NORMAL_HP.beforeFirstBoss;
  if (bossesDefeated === 1) return bossAlive ? NORMAL_HP.fromSecondBoss : NORMAL_HP.untilSecondBoss;
  if (bossesDefeated === 2 && !bossAlive && sinceBossKillMs < NEXT_BOSS_DELAY_MS - NORMAL_HP.lateLeadMs) return NORMAL_HP.fromSecondBoss;
  return NORMAL_HP.late;
}

export const CHARGER = {
  turnRadPerSec: 1.2,
  accel: 120,
  maxSpeedMul: 2.5,
  stopSteerAboveMarginPx: 30,
  /** until the 2nd boss: the heading stays within ±45° of straight down */
  earlyConeRad: Math.PI / 4,
  /** until the 2nd boss: stop steering this far above the player and keep the current line */
  earlyCommitAbovePx: 160,
  /** a released (dodged) charger turns back to straight down this fast */
  releaseTurnRadPerSec: 4,
} as const;

/** Turn `heading` toward `target` by at most `maxTurn` radians along the shortest direction. */
export function steerHeading(heading: number, target: number, maxTurn: number): number {
  const diff = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
  if (Math.abs(diff) <= maxTurn) return heading + diff;
  return heading + Math.sign(diff) * maxTurn;
}

/** early charger lock: homing (steering), committed (straight line, close to the player), released (dodged: falls straight down) */
export type ChargerLock = 'homing' | 'committed' | 'released';

const DOWN = Math.PI / 2;

/** Clamp a heading to within ±earlyConeRad of straight down. */
export function clampToDownCone(heading: number): number {
  const off = Math.atan2(Math.sin(heading - DOWN), Math.cos(heading - DOWN));
  const c = CHARGER.earlyConeRad;
  return DOWN + Math.min(c, Math.max(-c, off));
}

/**
 * One frame of an early (before the 2nd boss) charger.
 * homing: the player outside the down cone → released; within earlyCommitAbovePx above the player → committed;
 * otherwise steer toward the player, clamped to the cone. committed: heading kept. released: turn back to straight down.
 */
export function earlyChargerStep(
  heading: number,
  lock: ChargerLock,
  from: { x: number; y: number },
  to: { x: number; y: number },
  dtMs: number,
): { heading: number; lock: ChargerLock } {
  if (lock === 'released') return { heading: steerHeading(heading, DOWN, (CHARGER.releaseTurnRadPerSec * dtMs) / 1000), lock };
  if (lock === 'committed') return { heading, lock };
  const target = Math.atan2(to.y - from.y, to.x - from.x);
  const off = Math.atan2(Math.sin(target - DOWN), Math.cos(target - DOWN));
  if (Math.abs(off) > CHARGER.earlyConeRad) return earlyChargerStep(heading, 'released', from, to, dtMs);
  if (from.y >= to.y - CHARGER.earlyCommitAbovePx) return { heading, lock: 'committed' };
  return { heading: clampToDownCone(steerHeading(heading, target, (CHARGER.turnRadPerSec * dtMs) / 1000)), lock };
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
