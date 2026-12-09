// Pure rules: must not import phaser.

/** Visual id of a player bullet; GameScene maps it to a texture key. */
export type BulletLook = 'bolt4' | 'bolt5' | 'bolt6' | 'bolt7' | 'leaf' | 'crescent' | 'crescentAmber' | 'crescentOrange' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno' | 'dragon17' | 'dragon18' | 'dragon19' | 'dragon20' | 'dragon21' | 'wingL' | 'wingR';

/** All shots fly straight up; offsetX is relative to the player's x. */
export interface ShotSpec {
  offsetX: number;
  /** this shot's own look (Lv4-8 green leaves around the capsule); falls back to WeaponSpec.look */
  look?: BulletLook;
  /** px below the main shots' spawn point (Lv25+ wings hang lower); x PLAYER_ART_SCALE in the world */
  offsetY?: number;
}

export interface WeaponSpec {
  intervalMs: number;
  shots: readonly ShotSpec[];
  /** look of the main (center) shots; a ShotSpec.look overrides it per shot */
  look: BulletLook;
  /** damage per bullet (fractional allowed) */
  damage: number;
  /** crescent bullets pass through enemies, hitting each target once */
  pierce: boolean;
  /** bullet speed px/s */
  speed: number;
}

export const MIN_POWER_LEVEL = 1;
export const MAX_POWER_LEVEL = 32;
/** Lv25+: the Lv21 capsules and two violet wings fired together as one piece */
export const WING_LEVEL = 25;
/** wing centers from the volley center: outside the 5 capsules, root 25% above their bottom (mockup combo-A4) */
export const WING_OFFSET_PX = { x: 70, y: 26 } as const;
/** Lv25-27: each level fires faster and hits harder (Lv24: 119ms, 5.5) */
const WING_STAGE: Record<number, { intervalMs: number; damage: number }> = {
  25: { intervalMs: 110, damage: 6.0 },
  26: { intervalMs: 102, damage: 6.5 },
  27: { intervalMs: 95, damage: 7.0 },
};
const WING_TOP_LEVEL = 27;
/** Lv28-32 (until more is designed): the Lv27 weapon, damage +0.4 per level (Lv32 = 9.0) */
export const LATE_DAMAGE_PER_LEVEL = 0.4;
/** Lv22: the ult evolution starts (ult boost + move speed, app/src/logic/evolution.ts); Lv22-24 keep the Lv21 weapon */
export const EVOLUTION_LEVEL = 22;
export const PLAYER_BULLET_SPEED = 600; // px/s
export const LINE_SPACING_PX = 10;
/**
 * Lv4-8 leaf centers: inner pair, outer pair (px from the ship, x PLAYER_ART_SCALE in the world). As in the odd-evolution
 * sheet (leaf width w): the inner leaves sit ~0.5w out so they meet behind the capsule, the outer ones ~1.35w out so
 * they overlap the inner ones a little. The capsule is drawn in front, then the inner leaves (GameScene depths).
 */
export const LEAF_OFFSETS_PX = [7, 19] as const;
/** Lv9+ violet breath lines: line spacing = breath width (20), so the lines touch like the design sheet (5 lines: ±40px) */
export const CRESCENT_SPACING_PX = 20;
export const RAPID_FIRE_INTERVAL_FACTOR = 0.6;
/** from the 5-line piercing breath (Lv13) on, shots come faster */
export const FAST_FIRE_LEVEL = 13;
export const FAST_FIRE_INTERVAL_FACTOR = 0.85;

function clampLevel(level: number): number {
  const n = Number.isFinite(level) ? Math.trunc(level) : MIN_POWER_LEVEL;
  return Math.min(MAX_POWER_LEVEL, Math.max(MIN_POWER_LEVEL, n));
}

function lines(n: number, spacing: number = LINE_SPACING_PX): ShotSpec[] {
  return Array.from({ length: n }, (_, i) => ({ offsetX: (i - (n - 1) / 2) * spacing }));
}

/** Lv4-8: center capsule + 2 or 4 green leaves. Damage keeps volley power rising: 4.2, 5.1, 6, 7, 8. */
const LEAF_STAGE: Record<number, { center: BulletLook; leaves: 2 | 4; damage: number }> = {
  4: { center: 'bolt4', leaves: 2, damage: 1.4 },
  5: { center: 'bolt4', leaves: 2, damage: 1.7 },
  6: { center: 'bolt5', leaves: 4, damage: 1.2 },
  7: { center: 'bolt6', leaves: 4, damage: 1.4 },
  8: { center: 'bolt7', leaves: 4, damage: 1.6 },
};

/** center capsule first, then leaves from the inside out (left, right) */
function leafVolley(leaves: 2 | 4): ShotSpec[] {
  const shots: ShotSpec[] = [{ offsetX: 0 }];
  for (const d of LEAF_OFFSETS_PX.slice(0, leaves / 2)) shots.push({ offsetX: -d, look: 'leaf' }, { offsetX: d, look: 'leaf' });
  return shots;
}

/** Lv9-13: look follows the line count (sheet panel 2/3/4); levels that add no line raise damage instead */
const CRESCENT_EARLY: Record<number, { lines: number; look: BulletLook; damage: number }> = {
  9: { lines: 3, look: 'crescent', damage: 3.0 },
  10: { lines: 3, look: 'crescent', damage: 3.2 },
  11: { lines: 4, look: 'crescentAmber', damage: 3.2 },
  12: { lines: 4, look: 'crescentAmber', damage: 3.4 },
  13: { lines: 5, look: 'crescentOrange', damage: 3.4 },
};

const CRESCENT_BY_LEVEL: Record<number, { look: BulletLook; damage: number }> = {
  14: { look: 'crescentEmber', damage: 3.5 },
  15: { look: 'crescentBlaze', damage: 4.0 },
  16: { look: 'crescentInferno', damage: 4.5 },
};

/**
 * Lv17-21: dragon-emblem capsules (dragon-breath-level-04..08). Line spacing = capsule width so they touch.
 * Lv17 has 4 lines but is as wide as Lv16's five (4 x 25 = 5 x 20); damage keeps the volley power rising.
 */
const DRAGON_BREATH: Record<number, { look: BulletLook; lines: number; spacing: number; damage: number }> = {
  17: { look: 'dragon17', lines: 4, spacing: 25, damage: 5.9 },
  18: { look: 'dragon18', lines: 5, spacing: 21, damage: 4.9 },
  19: { look: 'dragon19', lines: 5, spacing: 21, damage: 5.1 },
  20: { look: 'dragon20', lines: 5, spacing: 22, damage: 5.3 },
  21: { look: 'dragon21', lines: 5, spacing: 22, damage: 5.5 },
};

function buildSpec(lv: number): WeaponSpec {
  const factor = lv >= FAST_FIRE_LEVEL ? FAST_FIRE_INTERVAL_FACTOR : 1;
  const intervalMs = Math.round((250 - ((lv - 1) * 110) / 20) * factor);
  const base = { intervalMs, speed: PLAYER_BULLET_SPEED };
  if (lv <= 3) return { ...base, shots: lines(lv), look: 'bolt4', damage: 1, pierce: false };
  if (lv <= 8) {
    const e = LEAF_STAGE[lv];
    return { ...base, shots: leafVolley(e.leaves), look: e.center, damage: e.damage, pierce: false };
  }
  if (lv <= 13) {
    const e = CRESCENT_EARLY[lv];
    return { ...base, shots: lines(e.lines, CRESCENT_SPACING_PX), look: e.look, damage: e.damage, pierce: true };
  }
  if (lv <= 16) return { ...base, shots: lines(5, CRESCENT_SPACING_PX), ...CRESCENT_BY_LEVEL[lv], pierce: true };
  const d = DRAGON_BREATH[lv];
  return {
    intervalMs,
    shots: lines(d.lines, d.spacing),
    look: d.look,
    damage: d.damage,
    pierce: true,
    speed: PLAYER_BULLET_SPEED,
  };
}

/**
 * Lv22-24 keep the Lv21 weapon (the ult evolution grows instead). Lv25+: Lv21 capsules + two wings appended last
 * (main lines first: fireWeapon's muzzle flash counts the shots without a look of their own).
 */
function buildLateSpec(lv: number): WeaponSpec {
  const base = buildSpec(21);
  if (lv < WING_LEVEL) return base;
  const stage = WING_STAGE[Math.min(lv, WING_TOP_LEVEL)];
  const damage = lv <= WING_TOP_LEVEL ? stage.damage : Math.round((stage.damage + LATE_DAMAGE_PER_LEVEL * (lv - WING_TOP_LEVEL)) * 10) / 10;
  return {
    ...base,
    intervalMs: stage.intervalMs,
    damage,
    shots: [
      ...base.shots,
      { offsetX: -WING_OFFSET_PX.x, offsetY: WING_OFFSET_PX.y, look: 'wingL' },
      { offsetX: WING_OFFSET_PX.x, offsetY: WING_OFFSET_PX.y, look: 'wingR' },
    ],
  };
}

const cache = new Map<number, WeaponSpec>();

/** Memoized per level so firing does not allocate. */
export function getWeaponSpec(level: number): WeaponSpec {
  const lv = clampLevel(level);
  let spec = cache.get(lv);
  if (!spec) {
    spec = lv <= 21 ? buildSpec(lv) : buildLateSpec(lv);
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
