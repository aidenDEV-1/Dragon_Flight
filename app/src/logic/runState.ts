// Mutable state of a single run. Pure module: must not import phaser.
import { createDash, DashState } from './dash';
import { createCounters, type RunCounters } from './hallOfFame';
import { createHealth, HealthState } from './playerHealth';
import { BONUS_DROP } from './powerups';
import { MIN_POWER_LEVEL } from './weapon';

export interface RunState {
  /** accumulated game time; stops while the scene is paused */
  elapsedMs: number;
  kills: number;
  /** bosses killed this run (drives the P level caps) */
  bossesDefeated: number;
  /** game time of the last boss kill (−Infinity before the first) */
  lastBossKillAtMs: number;
  /** score from bosses: damage × 10 + n-th kill × 5000 (integer) */
  bossScore: number;
  /** fractional damage points not yet added to bossScore */
  bossDamageCarry: number;
  /** coins picked up this run (not part of the score) */
  coins: number;
  health: HealthState;
  powerLevel: number;
  /** game time until which rapid fire (max-level P pickup) is active */
  rapidFireUntilMs: number;
  /** ultimate gauge, 0..100 */
  ultGauge: number;
  /** stored ultimate uses from ULT items; spent when the gauge is not full */
  ultCharges: number;
  /** shop shields held for this run (0..1); Q turns one into an active shield */
  shopShield: number;
  /** a ULT item has dropped this run (the guarantee before the 2nd boss then stays off) */
  ultDropped: boolean;
  dash: DashState;
  nextFireAtMs: number;
  spawnAccumulatorMs: number;
  /** game time of the next bonus powerup (GameScene randomizes it on create) */
  nextBonusAtMs: number;
  /** hall of fame counters for this run */
  counters: RunCounters;
  isOver: boolean;
}

export function createRunState(): RunState {
  return {
    elapsedMs: 0,
    kills: 0,
    bossesDefeated: 0,
    lastBossKillAtMs: -Infinity,
    bossScore: 0,
    bossDamageCarry: 0,
    coins: 0,
    health: createHealth(),
    powerLevel: MIN_POWER_LEVEL,
    rapidFireUntilMs: 0,
    ultGauge: 0,
    ultCharges: 0,
    shopShield: 0,
    ultDropped: false,
    dash: createDash(),
    nextFireAtMs: 0,
    spawnAccumulatorMs: 0,
    nextBonusAtMs: BONUS_DROP.maxMs,
    counters: createCounters(),
    isOver: false,
  };
}
