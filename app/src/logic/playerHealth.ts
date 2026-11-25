// Pure rules: must not import phaser.
// nowMs is GAME time (stops while paused), never wall-clock time.

export const PLAYER_MAX_HP = 3;
export const INVINCIBLE_MS = 1500;

export interface HealthState {
  hp: number;
  invincibleUntilMs: number;
}

export interface HitResult {
  state: HealthState;
  damaged: boolean;
  dead: boolean;
}

export function createHealth(): HealthState {
  return { hp: PLAYER_MAX_HP, invincibleUntilMs: 0 };
}

export function isInvincible(state: HealthState, nowMs: number): boolean {
  return nowMs < state.invincibleUntilMs;
}

export function applyHit(state: HealthState, nowMs: number): HitResult {
  if (state.hp <= 0) return { state, damaged: false, dead: true };
  if (isInvincible(state, nowMs)) return { state, damaged: false, dead: false };

  const hp = state.hp - 1;
  return {
    state: { hp, invincibleUntilMs: nowMs + INVINCIBLE_MS },
    damaged: true,
    dead: hp <= 0,
  };
}
