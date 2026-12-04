// Pure rules: must not import phaser.
import { healOne, HealthState } from './playerHealth';
import { MAX_POWER_LEVEL, nextPowerLevel } from './weapon';

export type PowerupKind = 'power' | 'shield' | 'heal' | 'ult';

export const POWERUP_DROP_CHANCE = 0.12;
export const POWERUP_WEIGHTS = { power: 60, shield: 15, heal: 25, ult: 3 } as const;
export const RAPID_FIRE_MS = 5000;

/** Bonus powerups drop on a game-time timer, independent of kills. */
export const BONUS_DROP = { minMs: 15000, maxMs: 20000, bossMinMs: 8000, bossMaxMs: 12000, edgeMarginPx: 40 } as const;

/** random ∈ [0, 1): uniform delay until the next bonus powerup (shorter while a boss lives). */
export function nextBonusDelayMs(random: number, bossAlive: boolean): number {
  const [min, max] = bossAlive ? [BONUS_DROP.bossMinMs, BONUS_DROP.bossMaxMs] : [BONUS_DROP.minMs, BONUS_DROP.maxMs];
  return Math.round(min + random * (max - min));
}

/** random ∈ [0, 1) */
export function shouldDropPowerup(random: number): boolean {
  return random < POWERUP_DROP_CHANCE;
}

/** random ∈ [0, 1): power → shield → heal → ult over a total of 103 ([.9709, 1) is ult) */
export function pickPowerupKind(random: number): PowerupKind {
  const w = POWERUP_WEIGHTS;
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
