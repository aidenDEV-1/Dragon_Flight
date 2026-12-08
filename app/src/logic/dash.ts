// Pure: must not import phaser. nowMs is game time.

/** distancePx = vertical; horizontal dashes go distanceXPx (1.5x, matching the 720px field vs the old 480px one) */
export const DASH = { distancePx: 120, distanceXPx: 180, durationMs: 100, cooldownMs: 3000, invincibleMs: 100 } as const;
export const DASH_SPEED = (DASH.distancePx * 1000) / DASH.durationMs; // 1200 px/s (vertical)
export const DASH_SPEED_X = (DASH.distanceXPx * 1000) / DASH.durationMs; // 1800 px/s (horizontal)

export interface DashState {
  /** game time when the next dash is allowed */
  readyAtMs: number;
  /** game time when the current dash ends (<= now: not dashing) */
  activeUntilMs: number;
  dirX: number;
  dirY: number;
  /** edge bump already played for this dash */
  bumped: boolean;
}

export function createDash(): DashState {
  return { readyAtMs: 0, activeUntilMs: 0, dirX: 0, dirY: 0, bumped: false };
}

/** Normalized 8-way direction from input axes (-1/0/1); null when both are 0. */
export function dashDirection(axisX: number, axisY: number): { x: number; y: number } | null {
  const x = Math.sign(axisX);
  const y = Math.sign(axisY);
  if (x === 0 && y === 0) return null;
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

/** Starts a dash when ready and a direction exists; otherwise returns the same state object. */
export function tryStartDash(state: DashState, axisX: number, axisY: number, nowMs: number): DashState {
  if (nowMs < state.readyAtMs) return state;
  const dir = dashDirection(axisX, axisY);
  if (!dir) return state;
  return {
    readyAtMs: nowMs + DASH.cooldownMs,
    activeUntilMs: nowMs + DASH.durationMs,
    dirX: dir.x,
    dirY: dir.y,
    bumped: false,
  };
}

export function isDashing(state: DashState, nowMs: number): boolean {
  return nowMs < state.activeUntilMs;
}

/** 0 = just used, 1 = ready. */
export function dashCooldownRatio(state: DashState, nowMs: number): number {
  if (nowMs >= state.readyAtMs) return 1;
  return Math.min(1, Math.max(0, 1 - (state.readyAtMs - nowMs) / DASH.cooldownMs));
}
