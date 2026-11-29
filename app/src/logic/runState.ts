// Mutable state of a single run. Pure module: must not import phaser.
import { createDash, DashState } from './dash';
import { createHealth, HealthState } from './playerHealth';
import { MIN_POWER_LEVEL } from './weapon';

export interface RunState {
  /** accumulated game time; stops while the scene is paused */
  elapsedMs: number;
  kills: number;
  /** coins picked up this run (not part of the score) */
  coins: number;
  health: HealthState;
  powerLevel: number;
  /** game time until which rapid fire (max-level P pickup) is active */
  rapidFireUntilMs: number;
  /** ultimate gauge, 0..100 */
  ultGauge: number;
  dash: DashState;
  nextFireAtMs: number;
  spawnAccumulatorMs: number;
  isOver: boolean;
}

export function createRunState(): RunState {
  return {
    elapsedMs: 0,
    kills: 0,
    coins: 0,
    health: createHealth(),
    powerLevel: MIN_POWER_LEVEL,
    rapidFireUntilMs: 0,
    ultGauge: 0,
    dash: createDash(),
    nextFireAtMs: 0,
    spawnAccumulatorMs: 0,
    isOver: false,
  };
}
