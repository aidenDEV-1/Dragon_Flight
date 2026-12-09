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
  /** holds fire while shielded; once the shield breaks it charges rageChargeMs before each 5-way volley */
  rageChargeMs: 1100,
  rageShots: 5,
  spreadDeg: 20,
  bulletSpeedMul: 1.1,
  /**
   * Spawned after this many boss kills (2nd boss down): a tough defender. Its shield blocks 6 volleys, it fires
   * slow 5-way volleys while shielded, never rages, and dies the moment the shield breaks.
   */
  toughAfterBosses: 2,
  toughShieldHits: 6,
  toughFireMs: 2000,
  toughSpreadDeg: 36,
  toughBulletSpeedMul: 0.6,
} as const;

export interface DefenderShield {
  up: boolean;
  /** shield blocks left (max → 0) */
  hitsLeft: number;
  /** shield blocks at spawn (3, or 6 when tough) */
  maxHits: number;
  /** body hits left once the shield is gone (1 → 0; tough defenders have 0: they die when the shield breaks) */
  bodyHitsLeft: number;
  /** spawned after the 2nd boss: fires while shielded, no rage */
  tough: boolean;
  /** last counted volley; hits from the same volley count once */
  lastVolleyId: number | null;
}

/** bossesDefeated at spawn: from the 2nd boss kill on, defenders are tough. */
export function createDefenderShield(bossesDefeated = 0): DefenderShield {
  const tough = bossesDefeated >= DEFENDER.toughAfterBosses;
  const maxHits = tough ? DEFENDER.toughShieldHits : DEFENDER.shieldHits;
  return { up: true, hitsLeft: maxHits, maxHits, bodyHitsLeft: tough ? 0 : DEFENDER.bodyHits, tough, lastVolleyId: null };
}

/** Shield just broke (normal defenders only): charge 1.1s before the first 5-way volley. */
export function defenderFireAtOnBreak(nowMs: number, nextFireAtMs: number): number {
  return Math.min(nextFireAtMs, nowMs + DEFENDER.rageChargeMs);
}

/** Shield texture level 3..0 (3 = full ring, 0 = broken) for the remaining blocks; 6 blocks map 2 per level. */
export function defenderRingLevel(hitsLeft: number, maxHits: number): number {
  if (hitsLeft <= 0) return 0;
  return Math.min(3, Math.ceil((hitsLeft * 3) / maxHits));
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
 * (direct calls in tests). The shield blocks 3 volleys (6 when tough); afterwards the body dies after bodyHitsLeft hits
 * (1; tough defenders have none, so they die on the volley that breaks the shield).
 */
export function defenderVolleyHit(shield: DefenderShield, volleyId?: number): DefenderHitResult {
  if (volleyId !== undefined && shield.lastVolleyId === volleyId) return { shield, counted: false, shieldBroke: false, dead: false };
  const lastVolleyId = volleyId ?? null;
  if (shield.up) {
    const hitsLeft = shield.hitsLeft - 1;
    const up = hitsLeft > 0;
    return { shield: { ...shield, up, hitsLeft, lastVolleyId }, counted: true, shieldBroke: !up, dead: !up && shield.bodyHitsLeft <= 0 };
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
