// Pure rules: must not import phaser (Vitest runs in node without a canvas).

export const CYCLE_MS = 180_000;

/** [secondsInCycle, pressure] — read from the user's graph (grid step = 1.0). */
export const CURVE_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0.4],
  [30, 1.0],
  [60, 1.6],
  [75, 1.0],
  [90, 2.0],
  [120, 2.6],
  [135, 1.8],
  [150, 3.0],
  [180, 3.8],
];

/** = 3.8 - 0.4: each cycle continues from the previous cycle's end value. */
export const CYCLE_PRESSURE_STEP = 3.4;
export const BOSS_SPAWN_IN_CYCLE_MS = 75_000;
export const BOSS_GRACE_END_IN_CYCLE_MS = 110_000;
export const BOSS_FIGHT_PRESSURE = 1.0;
/** First boss only: pressure ramps from BOSS_FIGHT_PRESSURE to the curve value at the defender unlock (110s), then holds until the boss dies. */
export const FIRST_BOSS_CAP_PRESSURE = curvePressure(BOSS_GRACE_END_IN_CYCLE_MS / 1000); // 2.4

export interface CycleTime {
  cycle: number;
  inCycleMs: number;
}

export interface DifficultyContext {
  bossAlive: boolean;
}

/** Cycle time when cycles simply roll every 180s (no boss holding the cycle). */
export function toCycleTime(elapsedMs: number): CycleTime {
  const ms = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  const cycle = Math.floor(ms / CYCLE_MS);
  return { cycle, inCycleMs: ms - cycle * CYCLE_MS };
}

/**
 * Cycle clock: which cycle we are in and the game time it started.
 * A cycle normally rolls over every 180s. If a boss is still alive at the cycle end,
 * the clock holds at the end (pressure stays at the cycle's end value; cycle 0: the first-boss cap applies instead) and the next cycle
 * starts from 0 at the moment the boss dies (no boss is ever skipped).
 */
export interface CycleClock {
  cycle: number;
  startMs: number;
}

export function createCycleClock(): CycleClock {
  return { cycle: 0, startMs: 0 };
}

/** Rolls into following cycles while no boss is alive; holds at the cycle end while one is. */
export function advanceCycleClock(clock: CycleClock, elapsedMs: number, bossAlive: boolean): CycleClock {
  if (bossAlive) return clock;
  let { cycle, startMs } = clock;
  while (elapsedMs - startMs >= CYCLE_MS) {
    cycle += 1;
    startMs += CYCLE_MS;
  }
  return cycle === clock.cycle ? clock : { cycle, startMs };
}

/** Call when a boss dies: if it died after its cycle ended, the next cycle starts right now. */
export function restartCycleIfLate(clock: CycleClock, nowMs: number): CycleClock {
  return nowMs - clock.startMs >= CYCLE_MS ? { cycle: clock.cycle + 1, startMs: nowMs } : clock;
}

export function cycleTimeOf(clock: CycleClock, elapsedMs: number): CycleTime {
  return { cycle: clock.cycle, inCycleMs: Math.min(CYCLE_MS, Math.max(0, elapsedMs - clock.startMs)) };
}

export function curvePressure(secondsInCycle: number): number {
  const last = CURVE_POINTS[CURVE_POINTS.length - 1];
  const s = Math.min(last[0], Math.max(0, Number.isFinite(secondsInCycle) ? secondsInCycle : 0));
  for (let i = 1; i < CURVE_POINTS.length; i += 1) {
    const [sb, pb] = CURVE_POINTS[i];
    if (s <= sb) {
      const [sa, pa] = CURVE_POINTS[i - 1];
      return pa + ((pb - pa) * (s - sa)) / (sb - sa);
    }
  }
  return last[1];
}

function inBossGrace(inCycleMs: number, ctx: DifficultyContext): boolean {
  return ctx.bossAlive && inCycleMs >= BOSS_SPAWN_IN_CYCLE_MS && inCycleMs < BOSS_GRACE_END_IN_CYCLE_MS;
}

/** The cycle-0 boss is alive (from its spawn mark on, even past the cycle end while the clock holds). */
function isFirstBossFight(ct: CycleTime, ctx: DifficultyContext): boolean {
  return ct.cycle === 0 && ctx.bossAlive && ct.inCycleMs >= BOSS_SPAWN_IN_CYCLE_MS;
}

export function firstBossPressure(inCycleMs: number): number {
  const span = BOSS_GRACE_END_IN_CYCLE_MS - BOSS_SPAWN_IN_CYCLE_MS;
  const t = Math.min(1, Math.max(0, (inCycleMs - BOSS_SPAWN_IN_CYCLE_MS) / span));
  return BOSS_FIGHT_PRESSURE + (FIRST_BOSS_CAP_PRESSURE - BOSS_FIGHT_PRESSURE) * t;
}

export function getPressure(ct: CycleTime, ctx: DifficultyContext): number {
  const { cycle, inCycleMs } = ct;
  const bonus = CYCLE_PRESSURE_STEP * cycle;
  if (isFirstBossFight(ct, ctx)) return firstBossPressure(inCycleMs);
  if (inBossGrace(inCycleMs, ctx)) return BOSS_FIGHT_PRESSURE + bonus;
  return curvePressure(inCycleMs / 1000) + bonus;
}

export interface DifficultyParams {
  pressure: number;
  /** ms between spawn events */
  spawnIntervalMs: number;
  /** normal-type HP; other kinds multiply it */
  baseEnemyHp: number;
  /** px/s */
  enemySpeed: number;
  /** px/s */
  enemyBulletSpeed: number;
  /** ms between shots per enemy */
  enemyFireIntervalMs: number;
}

export const PARAM_LIMITS = {
  minSpawnIntervalMs: 220,
  maxEnemyHp: 10,
  maxEnemySpeed: 320,
  maxEnemyBulletSpeed: 420,
  minEnemyFireIntervalMs: 900,
} as const;

export function paramsFromPressure(pressure: number): DifficultyParams {
  const p = Number.isFinite(pressure) && pressure > 0 ? pressure : 0;
  return {
    pressure: p,
    spawnIntervalMs: Math.max(PARAM_LIMITS.minSpawnIntervalMs, Math.round(1300 - 230 * p)),
    baseEnemyHp: Math.min(PARAM_LIMITS.maxEnemyHp, 1 + Math.floor(p)),
    enemySpeed: Math.min(PARAM_LIMITS.maxEnemySpeed, 110 + 35 * p),
    enemyBulletSpeed: Math.min(PARAM_LIMITS.maxEnemyBulletSpeed, 170 + 45 * p),
    enemyFireIntervalMs: Math.max(PARAM_LIMITS.minEnemyFireIntervalMs, Math.round(2600 - 300 * p)),
  };
}

export function getDifficulty(ct: CycleTime, ctx: DifficultyContext): DifficultyParams {
  return paramsFromPressure(getPressure(ct, ctx));
}

export type EnemyKind = 'normal' | 'charger' | 'sniper' | 'defender' | 'mine';
export const ENEMY_KINDS: readonly EnemyKind[] = ['normal', 'charger', 'sniper', 'defender', 'mine'];

/** Cycle-0 unlock times (in-cycle ms). The defender also unlocks early when no boss is alive. */
export const UNLOCK_AT_MS = { normal: 0, charger: 30_000, sniper: 50_000, defender: 90_000, mine: 120_000 } as const;

export function unlockedKinds(ct: CycleTime, ctx: DifficultyContext): EnemyKind[] {
  const { cycle, inCycleMs } = ct;
  let kinds: EnemyKind[];
  if (cycle >= 1) {
    kinds = [...ENEMY_KINDS];
  } else {
    kinds = ENEMY_KINDS.filter((kind) => {
      if (kind === 'defender') {
        return (inCycleMs >= UNLOCK_AT_MS.defender && !ctx.bossAlive) || inCycleMs >= BOSS_GRACE_END_IN_CYCLE_MS;
      }
      return inCycleMs >= UNLOCK_AT_MS[kind];
    });
  }
  // During a boss grace window — and for the whole first boss fight — minions are limited to the simple kinds.
  if (inBossGrace(inCycleMs, ctx) || isFirstBossFight(ct, ctx)) kinds = kinds.filter((kind) => kind === 'normal' || kind === 'charger');
  return kinds;
}

export function kindWeights(pressure: number, unlocked: readonly EnemyKind[]): Record<EnemyKind, number> {
  const p = Math.max(0, Number.isFinite(pressure) ? pressure : 0);
  const base: Record<EnemyKind, number> = {
    normal: Math.max(1, 6 - p),
    charger: 1 + 0.6 * p,
    sniper: 0.5 + 0.6 * p,
    defender: 0.4 * p,
    mine: 0.4 * p,
  };
  const weights = { normal: 0, charger: 0, sniper: 0, defender: 0, mine: 0 };
  for (const kind of unlocked) weights[kind] = base[kind];
  return weights;
}

/** random ∈ [0, 1). Returns 'normal' when every weight is 0. */
export function pickKind(weights: Record<EnemyKind, number>, random: number): EnemyKind {
  const total = ENEMY_KINDS.reduce((sum, kind) => sum + Math.max(0, weights[kind]), 0);
  if (total <= 0) return 'normal';
  const threshold = random * total;
  let acc = 0;
  let lastPositive: EnemyKind = 'normal';
  for (const kind of ENEMY_KINDS) {
    const w = Math.max(0, weights[kind]);
    if (w <= 0) continue;
    lastPositive = kind;
    acc += w;
    if (acc > threshold) return kind;
  }
  return lastPositive;
}
