// Pure rules: must not import phaser.

/** Visual id of a player bullet; GameScene maps it to a texture key. */
export type BulletLook = 'bolt4' | 'bolt5' | 'bolt6' | 'bolt7' | 'crescent' | 'crescentAmber' | 'crescentOrange' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno' | 'beam8' | 'beam11' | 'beam14';

/** Lv22-24 branch, chosen once per run when the weapon first reaches EVOLUTION_LEVEL. */
export type Evolution = 'pet' | 'beam' | 'ult';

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
  /** first pet's shots per volley (0 below Lv17) */
  petShots: number;
  /** bullet speed px/s (PLAYER_BULLET_SPEED unless the beam evolution) */
  speed: number;
  /** second pet's shots per volley (pet evolution only, 0 otherwise) */
  pet2Shots: number;
}

export const MIN_POWER_LEVEL = 1;
export const MAX_POWER_LEVEL = 24;
export const EVOLUTION_LEVEL = 22;
export const BEAM_SPEED = 900; // px/s
export const PLAYER_BULLET_SPEED = 600; // px/s
export const LINE_SPACING_PX = 10;
export const RAPID_FIRE_INTERVAL_FACTOR = 0.6;
export const PET_START_LEVEL = 17;
/** from the 5-line piercing breath (Lv13) on, shots come faster */
export const FAST_FIRE_LEVEL = 13;
export const FAST_FIRE_INTERVAL_FACTOR = 0.85;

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
  const factor = lv >= FAST_FIRE_LEVEL ? FAST_FIRE_INTERVAL_FACTOR : 1;
  const intervalMs = Math.round((250 - ((lv - 1) * 110) / 20) * factor);
  const base = { intervalMs, petShots: 0, speed: PLAYER_BULLET_SPEED, pet2Shots: 0 };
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
    petShots: lv - (PET_START_LEVEL - 1),
    speed: PLAYER_BULLET_SPEED,
    pet2Shots: 0,
  };
}

const BEAMS: Record<number, { look: BulletLook; damage: number }> = {
  22: { look: 'beam8', damage: 16.5 },
  23: { look: 'beam11', damage: 19.25 },
  24: { look: 'beam14', damage: 22 },
};

/** Lv22-24: Lv21 weapon, modified by the chosen evolution (null is treated like 'ult': plain Lv21 weapon). */
function buildEvolvedSpec(lv: number, evolution: Evolution | null): WeaponSpec {
  const base = buildSpec(21);
  if (evolution === 'pet') return { ...base, pet2Shots: lv - 19 }; // 3, 4, 5
  if (evolution === 'beam') {
    return { ...base, shots: [{ offsetX: -8 }, { offsetX: 8 }], ...BEAMS[lv], pierce: true, speed: BEAM_SPEED };
  }
  return base;
}

const cache = new Map<string, WeaponSpec>();

/** Memoized per level (and evolution above Lv21) so firing does not allocate. */
export function getWeaponSpec(level: number, evolution: Evolution | null = null): WeaponSpec {
  const lv = clampLevel(level);
  const key = lv <= 21 ? String(lv) : `${lv}:${evolution ?? 'none'}`;
  let spec = cache.get(key);
  if (!spec) {
    spec = lv <= 21 ? buildSpec(lv) : buildEvolvedSpec(lv, evolution);
    cache.set(key, spec);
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
