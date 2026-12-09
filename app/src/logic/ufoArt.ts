// Pure: must not import phaser.
import type { ShipKind } from './enemyStats';

/** UFO art is drawn in a 100x100 design space, then scaled to UFO_SIZE (1x units, square texture). */
export const UFO_DESIGN = 100;

/** texture width = height in 1x units (HD textures are this x RENDER_SCALE px) */
export const UFO_SIZE: Record<ShipKind, number> = { normal: 36, charger: 36, defender: 42, sniper: 36, drone: 26 };

/** face window (photo slot = the dome's inner glass) in design space, per kind; matches prepare-sprites.py UFO_SHIPS */
export const UFO_FACE: Record<ShipKind, { cx: number; cy: number; r: number }> = {
  normal: { cx: 50, cy: 42, r: 26 },
  charger: { cx: 50, cy: 42, r: 26 },
  sniper: { cx: 50, cy: 42, r: 26 },
  drone: { cx: 50, cy: 44, r: 26 },
  defender: { cx: 51, cy: 45, r: 24 }, // smaller: the shield bubble has to fit in the square
};

/** hit circle in design space (covers the dome and the disc) */
export const UFO_BODY: Record<ShipKind, { cx: number; cy: number; r: number }> = {
  normal: { cx: 50, cy: 56, r: 40 },
  charger: { cx: 50, cy: 56, r: 40 },
  defender: { cx: 50, cy: 50, r: 46 },
  sniper: { cx: 50, cy: 56, r: 40 },
  drone: { cx: 50, cy: 56, r: 40 },
};

/** Arcade circle body in texture px for a texture drawn at `density` (setCircle(radius, offsetX, offsetY)). */
export function ufoBodyCircle(kind: ShipKind, density: number): { radius: number; offsetX: number; offsetY: number } {
  const k = (UFO_SIZE[kind] * density) / UFO_DESIGN;
  const b = UFO_BODY[kind];
  return { radius: b.r * k, offsetX: (b.cx - b.r) * k, offsetY: (b.cy - b.r) * k };
}

/** Face window in texture px (photos are clipped to this circle). */
export function ufoFaceCircle(kind: ShipKind, density: number): { cx: number; cy: number; r: number } {
  const k = (UFO_SIZE[kind] * density) / UFO_DESIGN;
  const f = UFO_FACE[kind];
  return { cx: f.cx * k, cy: f.cy * k, r: f.r * k };
}
