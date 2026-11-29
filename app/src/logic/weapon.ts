// Pure rules: must not import phaser.

/** angleDeg: 0 = straight up, negative = to the left */
export interface ShotSpec {
  offsetX: number;
  angleDeg: number;
}

export interface WeaponSpec {
  intervalMs: number;
  shots: readonly ShotSpec[];
}

export const MIN_POWER_LEVEL = 1;
export const MAX_POWER_LEVEL = 20;
export const PLAYER_BULLET_SPEED = 600; // px/s
export const NARROW_STEP_DEG = 6;
export const FAN_TOTAL_DEG = 60;
export const DOUBLE_ROW_OFFSET_X = 10;
export const RAPID_FIRE_INTERVAL_FACTOR = 0.6;

function clampLevel(level: number): number {
  const n = Number.isFinite(level) ? Math.trunc(level) : MIN_POWER_LEVEL;
  return Math.min(MAX_POWER_LEVEL, Math.max(MIN_POWER_LEVEL, n));
}

function narrow(n: number, offsetX = 0): ShotSpec[] {
  return Array.from({ length: n }, (_, i) => ({ offsetX, angleDeg: (i - (n - 1) / 2) * NARROW_STEP_DEG }));
}

function fan(n: number, offsetX = 0): ShotSpec[] {
  const step = FAN_TOTAL_DEG / (n - 1);
  return Array.from({ length: n }, (_, i) => ({ offsetX, angleDeg: -FAN_TOTAL_DEG / 2 + i * step }));
}

function twoRows(make: (offsetX: number) => ShotSpec[]): ShotSpec[] {
  return [...make(-DOUBLE_ROW_OFFSET_X), ...make(DOUBLE_ROW_OFFSET_X)];
}

function buildSpec(lv: number): WeaponSpec {
  const tier = Math.ceil(lv / 5); // 1..4
  const k = lv - (tier - 1) * 5; // 1..5
  let shots: ShotSpec[];
  if (tier === 1) shots = narrow(k);
  else if (tier === 2) shots = twoRows((x) => narrow(k, x));
  else if (tier === 3) shots = fan(k + 4);
  else shots = twoRows((x) => fan(k + 4, x));
  return { intervalMs: Math.round(250 - ((lv - 1) * 110) / 19), shots };
}

const cache = new Map<number, WeaponSpec>();

/** Memoized per level so firing does not allocate. */
export function getWeaponSpec(level: number): WeaponSpec {
  const lv = clampLevel(level);
  let spec = cache.get(lv);
  if (!spec) {
    spec = buildSpec(lv);
    cache.set(lv, spec);
  }
  return spec;
}

export function nextPowerLevel(level: number): number {
  return Math.min(MAX_POWER_LEVEL, clampLevel(level) + 1);
}

export function fireIntervalMs(level: number, rapid: boolean): number {
  const base = getWeaponSpec(level).intervalMs;
  return rapid ? Math.round(base * RAPID_FIRE_INTERVAL_FACTOR) : base;
}
