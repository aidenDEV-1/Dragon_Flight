// Pure rules: must not import phaser.
// nowMs is GAME time (stops while paused), never wall-clock time.

export const PLAYER_MAX_HP = 3;
export const INVINCIBLE_MS = 1500;
export const SHIELD_BREAK_INVINCIBLE_MS = 1000;

export interface HealthState {
  hp: number;
  invincibleUntilMs: number;
  /** one-hit shield from the S powerup (does not stack) */
  shield: boolean;
}

export interface HitResult {
  state: HealthState;
  damaged: boolean;
  dead: boolean;
  shieldBroken: boolean;
}

export function createHealth(): HealthState {
  return { hp: PLAYER_MAX_HP, invincibleUntilMs: 0, shield: false };
}

export function isInvincible(state: HealthState, nowMs: number): boolean {
  return nowMs < state.invincibleUntilMs;
}

export function applyHit(state: HealthState, nowMs: number): HitResult {
  if (state.hp <= 0) return { state, damaged: false, dead: true, shieldBroken: false };
  if (isInvincible(state, nowMs)) return { state, damaged: false, dead: false, shieldBroken: false };
  if (state.shield) {
    return {
      state: { ...state, shield: false, invincibleUntilMs: nowMs + SHIELD_BREAK_INVINCIBLE_MS },
      damaged: false,
      dead: false,
      shieldBroken: true,
    };
  }

  const hp = state.hp - 1;
  return {
    state: { ...state, hp, invincibleUntilMs: nowMs + INVINCIBLE_MS },
    damaged: true,
    dead: hp <= 0,
    shieldBroken: false,
  };
}

export function healOne(state: HealthState): { state: HealthState; healed: boolean } {
  if (state.hp >= PLAYER_MAX_HP) return { state, healed: false };
  return { state: { ...state, hp: state.hp + 1 }, healed: true };
}
