// Pure rules: must not import phaser.
import { healOne, HealthState } from './playerHealth';
import { MAX_POWER_LEVEL, nextPowerLevel } from './weapon';

export type PowerupKind = 'power' | 'shield' | 'heal';

export const POWERUP_DROP_CHANCE = 0.12;
export const POWERUP_WEIGHTS = { power: 60, shield: 25, heal: 15 } as const;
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

/** random ∈ [0, 1): [0,0.6) power, [0.6,0.85) shield, [0.85,1) heal */
export function pickPowerupKind(random: number): PowerupKind {
  const total = POWERUP_WEIGHTS.power + POWERUP_WEIGHTS.shield + POWERUP_WEIGHTS.heal;
  const t = random * total;
  if (t < POWERUP_WEIGHTS.power) return 'power';
  if (t < POWERUP_WEIGHTS.power + POWERUP_WEIGHTS.shield) return 'shield';
  return 'heal';
}

export interface PowerupTarget {
  powerLevel: number;
  rapidFireUntilMs: number;
  health: HealthState;
}

export interface PowerupResult extends PowerupTarget {
  message: string;
}

export function applyPowerup(target: PowerupTarget, kind: PowerupKind, nowMs: number): PowerupResult {
  const base = { powerLevel: target.powerLevel, rapidFireUntilMs: target.rapidFireUntilMs, health: target.health };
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
  }
}
