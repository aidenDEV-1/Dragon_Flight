// Pure rules: must not import phaser.
import { LINE_SPACING_PX } from './weapon';

export const MUZZLE_FLASH = {
  durationMs: 75,
  startAlpha: 0.9,
  startScaleY: 0.6,
  endScaleY: 1.1,
  /** width for one line: 14px crescent + 4px each side */
  baseWidthPx: 22,
  /** y offset from the ship's centre (up is negative) */
  offsetY: -20,
  textureWidth: 32,
  textureHeight: 16,
} as const;

/** Flash width that covers every line: (lines - 1) * spacing + baseWidthPx. */
export function muzzleFlashWidthPx(lines: number, spacing: number = LINE_SPACING_PX): number {
  const n = Number.isFinite(lines) ? Math.max(1, Math.trunc(lines)) : 1;
  return (n - 1) * spacing + MUZZLE_FLASH.baseWidthPx;
}

/** ms since the shot → this frame's alpha / scaleY; null (hidden) before the shot or once it has faded. */
export function muzzleFlashFrame(sinceMs: number): { alpha: number; scaleY: number } | null {
  if (!(sinceMs >= 0) || sinceMs >= MUZZLE_FLASH.durationMs) return null;
  const t = sinceMs / MUZZLE_FLASH.durationMs;
  return {
    alpha: MUZZLE_FLASH.startAlpha * (1 - t),
    scaleY: MUZZLE_FLASH.startScaleY + (MUZZLE_FLASH.endScaleY - MUZZLE_FLASH.startScaleY) * t,
  };
}

export const HIT_SPARK = {
  count: 3,
  speedMin: 60,
  speedMax: 140,
  /** Phaser angles in degrees: 270 is up. A 120° fan pointing up */
  angleMin: 210,
  angleMax: 330,
  lifespanMinMs: 120,
  lifespanMaxMs: 180,
  startAlpha: 0.9,
  /** alive cap per color emitter: keeps piercing barrages cheap */
  maxAlive: 90,
  depth: 12,
} as const;

export const ULT_WAVE = {
  ringDelaysMs: [0, 120, 240],
  ringColors: [0xffffff, 0x80deea, 0xffd54f],
  ringDurationMs: 900,
  /** covers the 720x768 field from the ship at a bottom corner to the far top corner (≈1053) */
  maxRadiusPx: 1060,
  startWidthPx: 14,
  endWidthPx: 4,
  startAlpha: 0.9,
  depth: 50,
} as const;

export interface UltRing {
  radius: number;
  lineWidth: number;
  alpha: number;
  color: number;
}

/** ms since the ultimate → rings visible this frame (empty array when none). */
/** Lv24 ult evolution: five golden rings (same timing/size rules as ULT_WAVE). */
export const ULT_WAVE_FINAL = {
  ringDelaysMs: [0, 80, 160, 240, 320],
  ringColors: [0xffffff, 0xffe082, 0xffd54f, 0xffca28, 0xffb300],
} as const;

export function ultWaveRings(sinceMs: number, final = false): UltRing[] {
  const rings: UltRing[] = [];
  if (!(sinceMs >= 0)) return rings; // NaN / negative
  const delays: readonly number[] = final ? ULT_WAVE_FINAL.ringDelaysMs : ULT_WAVE.ringDelaysMs;
  const colors: readonly number[] = final ? ULT_WAVE_FINAL.ringColors : ULT_WAVE.ringColors;
  delays.forEach((delay, i) => {
    const s = (sinceMs - delay) / ULT_WAVE.ringDurationMs;
    if (s < 0 || s >= 1) return;
    const eased = 1 - (1 - s) * (1 - s);
    rings.push({
      radius: eased * ULT_WAVE.maxRadiusPx,
      lineWidth: ULT_WAVE.startWidthPx + (ULT_WAVE.endWidthPx - ULT_WAVE.startWidthPx) * s,
      alpha: ULT_WAVE.startAlpha * (1 - s),
      color: colors[i],
    });
  });
  return rings;
}

export const BOSS_INTRO = {
  durationMs: 900,
  fadeInMs: 150,
  fadeOutMs: 150,
  overlayAlpha: 0.45,
  stripeSlideMs: 200,
  blinkMs: 150,
  /** WARNING stops blinking (stays on) from here until the fade-out */
  steadyFromMs: 600,
  depth: 95,
} as const;

export interface BossIntroFrame {
  /** dark overlay alpha */
  overlayAlpha: number;
  /** 0 → 1: red stripes slide in from the sides */
  stripe: number;
  /** WARNING / name text alpha (blink, then steady, then fade out) */
  textAlpha: number;
}

/** ms since the intro started → frame values; null once it is over (or before it starts). */
export function bossIntroFrame(sinceMs: number, durationMs: number = BOSS_INTRO.durationMs): BossIntroFrame | null {
  const s = sinceMs;
  if (!(s >= 0) || s >= durationMs) return null;
  const fade = Math.min(1, s / BOSS_INTRO.fadeInMs, (durationMs - s) / BOSS_INTRO.fadeOutMs);
  const stripe = 1 - (1 - Math.min(1, s / BOSS_INTRO.stripeSlideMs)) ** 2;
  const blinkOn = s >= BOSS_INTRO.steadyFromMs || Math.floor(s / BOSS_INTRO.blinkMs) % 2 === 0;
  return { overlayAlpha: BOSS_INTRO.overlayAlpha * fade, stripe, textAlpha: blinkOn ? fade : 0.25 * fade };
}

/** Ultimate dragon flame: rises from the ship with the shockwave. */
export const ULT_FLAME = { durationMs: 900, riseY: 700, startScale: 0.45, endScale: 1, depth: 49 } as const;

/** ms since the ultimate → flame offset/scale/alpha; null outside the 0.9s window. */
export function ultFlameFrame(sinceMs: number): { dy: number; scale: number; alpha: number } | null {
  if (!(sinceMs >= 0) || sinceMs >= ULT_FLAME.durationMs) return null;
  const s = sinceMs / ULT_FLAME.durationMs;
  const eased = 1 - (1 - s) * (1 - s);
  return { dy: -ULT_FLAME.riseY * eased, scale: ULT_FLAME.startScale + (ULT_FLAME.endScale - ULT_FLAME.startScale) * eased, alpha: 1 - s };
}
