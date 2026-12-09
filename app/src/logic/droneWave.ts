// Pure rules: must not import phaser.
import type { Vec } from './playerHitbox';

/** Fortress drone attack: charge, then wifi-like arcs straight down from the drone. */
export const DRONE_WAVE = {
  chargeMs: 500, // the drone glows this long before the first arc
  arcs: 3,
  arcGapMs: 150,
  speed: 220, // px/s, radius growth
  halfSpreadRad: (25 * Math.PI) / 180, // 50° fan
  halfThickness: 4, // 8px line
  startRadius: 10,
  maxRadius: 900, // gone once past the bottom of the 768px field
  originOffsetY: 10, // arcs start just under the drone's centre
  color: 0x76ff03,
} as const;

/** Radius of an arc that started at startMs (startRadius before that). */
export function waveRadius(startMs: number, nowMs: number): number {
  return DRONE_WAVE.startRadius + (DRONE_WAVE.speed * Math.max(0, nowMs - startMs)) / 1000;
}

/** Is (px, py) on the arc band: |distance − radius| ≤ halfThickness and within ±halfSpread of `angle`. */
export function pointOnWave(px: number, py: number, cx: number, cy: number, angle: number, radius: number): boolean {
  const dist = Math.hypot(px - cx, py - cy);
  if (Math.abs(dist - radius) > DRONE_WAVE.halfThickness) return false;
  let d = Math.atan2(py - cy, px - cx) - angle;
  d = Math.atan2(Math.sin(d), Math.cos(d)); // wrap to [-π, π]
  return Math.abs(d) <= DRONE_WAVE.halfSpreadRad;
}

/** Polygon (player hitbox) touches the arc: samples 8 points per edge (the band is thinner than the hitbox). */
export function polygonHitsWave(poly: readonly Vec[], cx: number, cy: number, angle: number, radius: number): boolean {
  const SAMPLES = 8;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    for (let s = 0; s < SAMPLES; s += 1) {
      const t = s / SAMPLES;
      if (pointOnWave(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, cx, cy, angle, radius)) return true;
    }
  }
  return false;
}
