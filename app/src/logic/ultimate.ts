// Pure rules: must not import phaser.

export const ULT_MAX = 100;
export const ULT_PER_KILL = 2;
export const ULT_PER_SECOND = 1;
export const ULT_PER_BOSS_HIT = 0.1;
export const ULT_INVINCIBLE_MS = 1500;
export const ULT_BOSS_DAMAGE_RATIO = 0.1;

export function chargeUlt(gauge: number, amount: number): number {
  const g = Number.isFinite(gauge) ? gauge : 0;
  return Math.min(ULT_MAX, Math.max(0, g + amount));
}

export function chargeByTime(gauge: number, dtMs: number): number {
  return chargeUlt(gauge, (dtMs / 1000) * ULT_PER_SECOND);
}

export function canUseUlt(gauge: number): boolean {
  return gauge >= ULT_MAX;
}

export type UltSource = 'gauge' | 'charge';

/** Gauge first (keeps stored charges); a stored charge works at any gauge level. null = nothing to spend. */
export function pickUltSource(gauge: number, charges: number): UltSource | null {
  if (canUseUlt(gauge)) return 'gauge';
  if (Number.isFinite(charges) && charges >= 1) return 'charge';
  return null;
}

export function ultInvincibleUntil(currentUntilMs: number, nowMs: number): number {
  return Math.max(currentUntilMs, nowMs + ULT_INVINCIBLE_MS);
}
