// Pure rules: must not import phaser.
import { PLAYER_ART_SCALE } from './artScale';
import type { Segment } from './geometry';

export interface Vec {
  x: number;
  y: number;
}

/** Dragon hitbox at 1x art, around the sprite centre: head 8px wide (y −20) → chest 14px wide (y +6). Convex, clockwise. */
export const DRAGON_HITBOX: readonly Vec[] = [
  { x: -4, y: -20 },
  { x: 4, y: -20 },
  { x: 7, y: 6 },
  { x: -7, y: 6 },
];

/** DRAGON_HITBOX scaled with the dragon sprite (PLAYER_ART_SCALE): what collisions use. */
export const PLAYER_HITBOX: readonly Vec[] = DRAGON_HITBOX.map((p) => ({ x: p.x * PLAYER_ART_SCALE, y: p.y * PLAYER_ART_SCALE }));

/** Bounding box of PLAYER_HITBOX relative to the centre (physics body + pickups). */
export const DRAGON_HITBOX_BOUNDS = {
  left: -7 * PLAYER_ART_SCALE,
  top: -20 * PLAYER_ART_SCALE,
  width: 14 * PLAYER_ART_SCALE,
  height: 26 * PLAYER_ART_SCALE,
} as const;

export function hitboxAt(x: number, y: number): Vec[] {
  return PLAYER_HITBOX.map((p) => ({ x: x + p.x, y: y + p.y }));
}

const cross = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);

/** Inside or on the edge of a convex polygon (any winding). */
export function pointInConvex(poly: readonly Vec[], px: number, py: number): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const c = cross(a.x, a.y, b.x, b.y, px, py);
    if (c === 0) continue;
    const s = c > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

export function distPointToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Circle (enemy bullet body) touches the polygon. */
export function polygonHitsCircle(poly: readonly Vec[], cx: number, cy: number, r: number): boolean {
  if (pointInConvex(poly, cx, cy)) return true;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (distPointToSegment(cx, cy, a.x, a.y, b.x, b.y) <= r) return true;
  }
  return false;
}

function project(points: readonly Vec[], ax: number, ay: number): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of points) {
    const v = p.x * ax + p.y * ay;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/** Axis-aligned rect (enemy / boss body) overlaps the convex polygon — separating axis test. */
export function polygonHitsRect(poly: readonly Vec[], x: number, y: number, w: number, h: number): boolean {
  const rect: Vec[] = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  const axes: Vec[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    axes.push({ x: -(b.y - a.y), y: b.x - a.x });
  }
  for (const ax of axes) {
    const [p0, p1] = project(poly, ax.x, ax.y);
    const [r0, r1] = project(rect, ax.x, ax.y);
    if (p1 < r0 || r1 < p0) return false;
  }
  return true;
}

/** Two convex polygons overlap (separating axis test on both polygons' edge normals). */
export function polygonsOverlap(a: readonly Vec[], b: readonly Vec[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i += 1) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const ax = -(q.y - p.y);
      const ay = q.x - p.x;
      const [a0, a1] = project(a, ax, ay);
      const [b0, b1] = project(b, ax, ay);
      if (a1 < b0 || b1 < a0) return false;
    }
  }
  return true;
}

function segmentsIntersect(a: Vec, b: Vec, c: Vec, d: Vec): boolean {
  const d1 = cross(c.x, c.y, d.x, d.y, a.x, a.y);
  const d2 = cross(c.x, c.y, d.x, d.y, b.x, b.y);
  const d3 = cross(a.x, a.y, b.x, b.y, c.x, c.y);
  const d4 = cross(a.x, a.y, b.x, b.y, d.x, d.y);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Beam (segment with half width) touches the polygon. */
export function polygonHitsBeam(poly: readonly Vec[], seg: Segment, halfWidth: number): boolean {
  const s0 = { x: seg.x1, y: seg.y1 };
  const s1 = { x: seg.x2, y: seg.y2 };
  if (pointInConvex(poly, s0.x, s0.y) || pointInConvex(poly, s1.x, s1.y)) return true;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (segmentsIntersect(s0, s1, a, b)) return true;
    if (distPointToSegment(a.x, a.y, s0.x, s0.y, s1.x, s1.y) <= halfWidth) return true;
  }
  return false;
}
