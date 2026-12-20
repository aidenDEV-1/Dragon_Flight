// Pure: must not import phaser.
import { GAME_WIDTH } from '../config/constants';
import { bossSpawnMarkMs, type CycleTime } from './difficulty';

export type BossKind = 'A' | 'B' | 'W';
export type BossPhase = 'P1' | 'P2' | 'FINAL';

export const BOSS = {
  baseHp: 350,
  hpPerCycle: 0.5,
  phase2At: 0.6,
  finalAt: 0.25,
  phaseInvulnMs: 1000,
  enterMs: 2000,
  startY: -80,
  fightY: 120,
} as const;

/** Boss score: 10 points per damage dealt, n × 5000 for the n-th boss killed. */
export const BOSS_SCORE = { perDamage: 10, killBase: 5000 } as const;

export function bossKillScore(nth: number): number {
  return Math.max(0, Math.trunc(nth)) * BOSS_SCORE.killBase;
}

export const BOSS_NAMES: Record<BossKind, string> = { A: '포격함', B: '요새', W: '왁뿌볼' };

/** Pattern intervals shrink each cycle (cycle 1 ≈ 13% faster). */
export function bossIntervalFactor(cycle: number): number {
  return 1 / (1 + 0.15 * Math.max(0, cycle));
}

export const BOSS_B_LASER = { telegraphMs: 700, beamMs: 400, halfWidth: 12, minColumnGap: 80, minX: 40, maxX: GAME_WIDTH - 40 } as const;

/**
 * Fortress eye laser: after a telegraph, a thick beam from the eye sweeps its bottom end across coverFrac of the
 * field, starting at the edge on the player's side, so the far third stays safe. No snipers or drones appear meanwhile.
 */
export const BOSS_B_EYE_LASER = { firstDelayMs: 4000, everyMs: 11000, telegraphMs: 1000, sweepMs: 2400, halfWidth: 26, coverFrac: 2 / 3, edgePx: 24 } as const;

/** Bottom-end x of the eye beam at sweep progress t (0..1, clamped; NaN → 0). */
export function eyeSweepX(fromLeft: boolean, t: number): number {
  const { coverFrac, edgePx } = BOSS_B_EYE_LASER;
  const k = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  const span = GAME_WIDTH * coverFrac - edgePx;
  return fromLeft ? edgePx + k * span : GAME_WIDTH - edgePx - k * span;
}

/** True from the skill's start through its telegraph and sweep. */
export function eyeLaserBusy(startedAtMs: number | null, nowMs: number): boolean {
  if (startedAtMs === null) return false;
  const { telegraphMs, sweepMs } = BOSS_B_EYE_LASER;
  return nowMs >= startedAtMs && nowMs < startedAtMs + telegraphMs + sweepMs;
}

/** Second laser column at least minColumnGap away from firstX. `rand` is called up to 5 times. */
export function pickSecondColumn(rand: () => number, firstX: number): number {
  const { minX, maxX, minColumnGap } = BOSS_B_LASER;
  for (let i = 0; i < 5; i += 1) {
    const x = minX + rand() * (maxX - minX);
    if (Math.abs(x - firstX) >= minColumnGap) return x;
  }
  const right = firstX + 120;
  return right <= maxX ? right : Math.max(minX, firstX - 120);
}

/** 1st gunship (dragon), 2nd waxball, 3rd fortress (dragon); later cycles (finale off, e2e only) repeat */
const BOSS_ORDER: readonly BossKind[] = ['A', 'W', 'B'];

export function bossKindForCycle(cycle: number): BossKind {
  const n = BOSS_ORDER.length;
  return BOSS_ORDER[((Math.trunc(cycle) % n) + n) % n];
}

/** the run's 3 bosses (2026-12-20: the 3rd, the fortress dragon, has 600 by request) */
const BOSS_HP: readonly number[] = [350, 525, 600];

/** HP per cycle: the table above, then +50% of the base per cycle (later cycles: finale off, e2e only) */
export function bossMaxHp(cycle: number): number {
  const c = Math.max(0, Math.trunc(cycle));
  if (c < BOSS_HP.length) return BOSS_HP[c];
  return Math.round(BOSS.baseHp * (1 + BOSS.hpPerCycle * c));
}

export function bossPhaseFor(hp: number, maxHp: number): BossPhase {
  const ratio = maxHp > 0 ? hp / maxHp : 0;
  if (ratio > BOSS.phase2At) return 'P1';
  if (ratio > BOSS.finalAt) return 'P2';
  return 'FINAL';
}

/** True when the cycle time crosses its boss mark (cycle 0: 55s, later: 75s) this frame and no boss is alive. */
export function shouldSpawnBoss(a: CycleTime, b: CycleTime, bossAlive: boolean): boolean {
  if (bossAlive) return false;
  const mark = bossSpawnMarkMs(b.cycle);
  if (a.cycle === b.cycle) return a.inCycleMs < mark && b.inCycleMs >= mark;
  return b.inCycleMs >= mark;
}

export interface BossHealth {
  hp: number;
  maxHp: number;
  phase: BossPhase;
  invulnUntilMs: number;
}

export interface BossDamageResult {
  health: BossHealth;
  phaseChanged: boolean;
  dead: boolean;
}

export function applyBossDamage(h: BossHealth, damage: number, nowMs: number, ignoreInvuln = false): BossDamageResult {
  if (!ignoreInvuln && nowMs < h.invulnUntilMs) return { health: h, phaseChanged: false, dead: false };
  const hp = Math.max(0, h.hp - damage);
  const phase = bossPhaseFor(hp, h.maxHp);
  const phaseChanged = phase !== h.phase;
  const dead = hp <= 0;
  const invulnUntilMs = phaseChanged && !dead ? nowMs + BOSS.phaseInvulnMs : h.invulnUntilMs;
  return { health: { ...h, hp, phase, invulnUntilMs }, phaseChanged, dead };
}
