// Pure rules: must not import phaser.
import { healOne, HealthState } from './playerHealth';
import { MAX_POWER_LEVEL, nextPowerLevel } from './weapon';

export type PowerupKind = 'power' | 'shield' | 'heal' | 'ult';

export const POWERUP_DROP_CHANCE = 0.12;
export const POWERUP_WEIGHTS = { power: 60, shield: 15, heal: 25, ult: 3 } as const;
/** at max level (Lv32): fewer P rolls (they become diamonds); shield / heal / ult keep their 15:25:3 ratio */
export const MAX_LEVEL_WEIGHTS = { power: 35, shield: 23, heal: 37, ult: 5 } as const;
export const RAPID_FIRE_MS = 5000;

/** Bonus powerups drop on a game-time timer, independent of kills. */
export const BONUS_DROP = { minMs: 15000, maxMs: 20000, bossMinMs: 8000, bossMaxMs: 12000, edgeMarginPx: 40 } as const;
/** from this pressure on, items come a bit more often: kill drops ×1.25 (12% → 15%), bonus delay ×0.8 */
export const RICH_DROP = { pressure: 4.0, chanceMul: 1.25, delayMul: 0.8 } as const;
/** until the 2nd boss: if no ULT item has dropped yet this long after the 1st kill, one drops (20s before the 2nd boss) */
export const ULT_GUARANTEE = { afterFirstKillMs: 20000 } as const;

/** random ∈ [0, 1): uniform delay until the next bonus powerup (shorter while a boss lives, ×0.8 from pressure 4.0). */
export function nextBonusDelayMs(random: number, bossAlive: boolean, pressure = 0): number {
  const [min, max] = bossAlive ? [BONUS_DROP.bossMinMs, BONUS_DROP.bossMaxMs] : [BONUS_DROP.minMs, BONUS_DROP.maxMs];
  const mul = pressure >= RICH_DROP.pressure ? RICH_DROP.delayMul : 1;
  return Math.round((min + random * (max - min)) * mul);
}

/** random ∈ [0, 1): 12%, or 15% from pressure 4.0 */
export function shouldDropPowerup(random: number, pressure = 0): boolean {
  const chance = pressure >= RICH_DROP.pressure ? POWERUP_DROP_CHANCE * RICH_DROP.chanceMul : POWERUP_DROP_CHANCE;
  return random < chance;
}

/** One guaranteed ULT item before the 2nd boss: 1st boss dead, 2nd not here yet, 20s since the kill, none dropped this run. */
export function shouldForceUltDrop(bossesDefeated: number, bossAlive: boolean, sinceKillMs: number, ultDropped: boolean): boolean {
  return !ultDropped && bossesDefeated === 1 && !bossAlive && sinceKillMs >= ULT_GUARANTEE.afterFirstKillMs;
}

/** random ∈ [0, 1): power → shield → heal → ult over a total of 103 ([.9709, 1) is ult) */
/** random ∈ [0, 1): power → shield → heal → ult (normal 60/15/25/3, max level 35/23/37/5) */
export function pickPowerupKind(random: number, atMaxLevel = false): PowerupKind {
  const w = atMaxLevel ? MAX_LEVEL_WEIGHTS : POWERUP_WEIGHTS;
  const t = random * (w.power + w.shield + w.heal + w.ult);
  if (t < w.power) return 'power';
  if (t < w.power + w.shield) return 'shield';
  if (t < w.power + w.shield + w.heal) return 'heal';
  return 'ult';
}

export interface PowerupTarget {
  powerLevel: number;
  rapidFireUntilMs: number;
  health: HealthState;
  /** stored ultimate uses (ULT item) */
  ultCharges: number;
}

export interface PowerupResult extends PowerupTarget {
  message: string;
}

export function applyPowerup(target: PowerupTarget, kind: PowerupKind, nowMs: number): PowerupResult {
  const base = { powerLevel: target.powerLevel, rapidFireUntilMs: target.rapidFireUntilMs, health: target.health, ultCharges: target.ultCharges };
  switch (kind) {
    case 'power':
      if (target.powerLevel < MAX_POWER_LEVEL) {
        return { ...base, powerLevel: nextPowerLevel(target.powerLevel), message: 'POWER UP!' };
      }
      // overwrite (not extend) the remaining rapid-fire time
      return { ...base, rapidFireUntilMs: nowMs + RAPID_FIRE_MS, message: 'RAPID FIRE!' };
    case 'shield':
      return { ...base, health: { ...target.health, shield: true }, message: 'SHIELD!' };
    case 'heal': {
      const { state, healed } = healOne(target.health);
      return { ...base, health: state, message: healed ? 'HP +1' : 'HP FULL' };
    }
    case 'ult':
      return { ...base, ultCharges: target.ultCharges + 1, message: 'ULT +1' };
  }
}
