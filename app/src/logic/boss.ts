// Pure: must not import phaser.
import { BOSS_SPAWN_IN_CYCLE_MS, toCycleTime } from './difficulty';

export type BossKind = 'A' | 'B';
export type BossPhase = 'P1' | 'P2' | 'FINAL';

export const BOSS = {
  baseHp: 350,
  hpPerCycle: 0.5,
  killCredit: 5000,
  phase2At: 0.6,
  finalAt: 0.25,
  phaseInvulnMs: 1000,
  enterMs: 2000,
  startY: -80,
  fightY: 120,
} as const;

export const BOSS_NAMES: Record<BossKind, string> = { A: '포격함', B: '요새' };

/** Pattern intervals shrink each cycle (cycle 1 ≈ 13% faster). */
export function bossIntervalFactor(cycle: number): number {
  return 1 / (1 + 0.15 * Math.max(0, cycle));
}

export const BOSS_B_LASER = { telegraphMs: 700, beamMs: 400, halfWidth: 12, minColumnGap: 80, minX: 40, maxX: 440 } as const;

/** Second laser column at least minColumnGap away from firstX. `rand` is called up to 5 times. */
export function pickSecondColumn(rand: () => number, firstX: number): number {
  const { minX, maxX, minColumnGap } = BOSS_B_LASER;
  for (let i = 0; i < 5; i += 1) {
    const x = minX + rand() * (maxX - minX);
    if (Math.abs(x - firstX) >= minColumnGap) return x;
  }
  const right = firstX + 120;
  return right <= maxX ? right : Math.max(minX, firstX - 120);
}

export function bossKindForCycle(cycle: number): BossKind {
  return cycle % 2 === 0 ? 'A' : 'B';
}

export function bossMaxHp(cycle: number): number {
  return Math.round(BOSS.baseHp * (1 + BOSS.hpPerCycle * Math.max(0, cycle)));
}

export function bossPhaseFor(hp: number, maxHp: number): BossPhase {
  const ratio = maxHp > 0 ? hp / maxHp : 0;
  if (ratio > BOSS.phase2At) return 'P1';
  if (ratio > BOSS.finalAt) return 'P2';
  return 'FINAL';
}

/** True when game time crosses the in-cycle 75s mark this frame and no boss is alive. */
export function shouldSpawnBoss(prevElapsedMs: number, elapsedMs: number, bossAlive: boolean): boolean {
  if (bossAlive) return false;
  const a = toCycleTime(prevElapsedMs);
  const b = toCycleTime(elapsedMs);
  if (a.cycle === b.cycle) return a.inCycleMs < BOSS_SPAWN_IN_CYCLE_MS && b.inCycleMs >= BOSS_SPAWN_IN_CYCLE_MS;
  return b.inCycleMs >= BOSS_SPAWN_IN_CYCLE_MS;
}

export interface BossHealth {
  hp: number;
  maxHp: number;
  phase: BossPhase;
  invulnUntilMs: number;
}

export interface BossDamageResult {
  health: BossHealth;
  phaseChanged: boolean;
  dead: boolean;
}

export function applyBossDamage(h: BossHealth, damage: number, nowMs: number, ignoreInvuln = false): BossDamageResult {
  if (!ignoreInvuln && nowMs < h.invulnUntilMs) return { health: h, phaseChanged: false, dead: false };
  const hp = Math.max(0, h.hp - damage);
  const phase = bossPhaseFor(hp, h.maxHp);
  const phaseChanged = phase !== h.phase;
  const dead = hp <= 0;
  const invulnUntilMs = phaseChanged && !dead ? nowMs + BOSS.phaseInvulnMs : h.invulnUntilMs;
  return { health: { ...h, hp, phase, invulnUntilMs }, phaseChanged, dead };
}
