// Pure rules: must not import phaser.

/** Visual id of a player bullet; GameScene maps it to a texture key. */
export type BulletLook = 'bolt4' | 'bolt5' | 'bolt6' | 'bolt7' | 'crescent' | 'crescentAmber' | 'crescentOrange' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno';

/** All shots fly straight up; offsetX is relative to the player's x. */
export interface ShotSpec {
  offsetX: number;
}

export interface WeaponSpec {
  intervalMs: number;
  shots: readonly ShotSpec[];
  look: BulletLook;
  /** damage per bullet (fractional allowed) */
  damage: number;
  /** crescent bullets pass through enemies, hitting each target once */
  pierce: boolean;
  /** pet homing missiles per volley (0 below Lv17) */
  petMissiles: number;
}

export const MIN_POWER_LEVEL = 1;
export const MAX_POWER_LEVEL = 21;
export const PLAYER_BULLET_SPEED = 600; // px/s
export const LINE_SPACING_PX = 10;
export const RAPID_FIRE_INTERVAL_FACTOR = 0.6;
export const PET_START_LEVEL = 17;

function clampLevel(level: number): number {
  const n = Number.isFinite(level) ? Math.trunc(level) : MIN_POWER_LEVEL;
  return Math.min(MAX_POWER_LEVEL, Math.max(MIN_POWER_LEVEL, n));
}

const round1 = (x: number): number => Math.round(x * 10) / 10;

function lines(n: number): ShotSpec[] {
  return Array.from({ length: n }, (_, i) => ({ offsetX: (i - (n - 1) / 2) * LINE_SPACING_PX }));
}

const BOLT_BY_LEVEL: Record<number, { look: BulletLook; damage: number }> = {
  6: { look: 'bolt5', damage: 1.2 },
  7: { look: 'bolt6', damage: 1.4 },
  8: { look: 'bolt7', damage: 1.6 },
};

/** Lv9-13: start at 3 lines; levels that add no line raise damage and deepen the color instead */
const CRESCENT_EARLY: Record<number, { lines: number; look: BulletLook; damage: number }> = {
  9: { lines: 3, look: 'crescent', damage: 3.0 },
  10: { lines: 3, look: 'crescentAmber', damage: 3.2 },
  11: { lines: 4, look: 'crescentAmber', damage: 3.2 },
  12: { lines: 4, look: 'crescentOrange', damage: 3.4 },
  13: { lines: 5, look: 'crescentOrange', damage: 3.4 },
};

const CRESCENT_BY_LEVEL: Record<number, { look: BulletLook; damage: number }> = {
  14: { look: 'crescentEmber', damage: 3.5 },
  15: { look: 'crescentBlaze', damage: 4.0 },
  16: { look: 'crescentInferno', damage: 4.5 },
};

function buildSpec(lv: number): WeaponSpec {
  const intervalMs = Math.round(250 - ((lv - 1) * 110) / 20);
  const base = { intervalMs, petMissiles: 0 };
  if (lv <= 5) return { ...base, shots: lines(lv), look: 'bolt4', damage: 1, pierce: false };
  if (lv <= 8) return { ...base, shots: lines(5), ...BOLT_BY_LEVEL[lv], pierce: false };
  if (lv <= 13) {
    const e = CRESCENT_EARLY[lv];
    return { ...base, shots: lines(e.lines), look: e.look, damage: e.damage, pierce: true };
  }
  if (lv <= 16) return { ...base, shots: lines(5), ...CRESCENT_BY_LEVEL[lv], pierce: true };
  return {
    intervalMs,
    shots: lines(5),
    look: 'crescentInferno',
    damage: round1(4.5 + (lv - 16) * 0.2),
    pierce: true,
    petMissiles: lv - (PET_START_LEVEL - 1),
  };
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
