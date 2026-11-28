// Pure: must not import phaser.

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Longer than the 480x800 screen diagonal (~933px). */
export const RAY_LENGTH = 1200;

export function distancePointToSegment(px: number, py: number, s: Segment): number {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - s.x1, py - s.y1);
  const t = Math.max(0, Math.min(1, ((px - s.x1) * dx + (py - s.y1) * dy) / lenSq));
  return Math.hypot(px - (s.x1 + t * dx), py - (s.y1 + t * dy));
}

export function extendRay(x: number, y: number, angleRad: number, length = RAY_LENGTH): Segment {
  return { x1: x, y1: y, x2: x + Math.cos(angleRad) * length, y2: y + Math.sin(angleRad) * length };
}

/** Boundary counts as inside. */
export function isInsideCircle(px: number, py: number, cx: number, cy: number, r: number): boolean {
  return Math.hypot(px - cx, py - cy) <= r;
}
