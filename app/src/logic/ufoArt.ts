// Pure: must not import phaser.
import type { ShipKind } from './enemyStats';

/** UFO art is drawn in a 100x100 design space, then scaled to UFO_SIZE (1x units, square texture). */
export const UFO_DESIGN = 100;

/** texture width = height in 1x units (HD textures are this x RENDER_SCALE px) */
export const UFO_SIZE: Record<ShipKind, number> = { normal: 36, charger: 36, defender: 42, sniper: 36, drone: 26 };

/** face window (photo slot) in design space: same for every kind */
export const UFO_FACE = { cx: 50, cy: 42, r: 26 } as const;

/** hit circle in design space (covers the dome and the disc) */
export const UFO_BODY: Record<ShipKind, { cx: number; cy: number; r: number }> = {
  normal: { cx: 50, cy: 56, r: 40 },
  charger: { cx: 50, cy: 56, r: 40 },
  defender: { cx: 50, cy: 50, r: 46 },
  sniper: { cx: 50, cy: 56, r: 40 },
  drone: { cx: 50, cy: 56, r: 40 },
};

export interface UfoPalette {
  main: number;
  dark: number;
  light: number;
}

export const UFO_PALETTE: Record<ShipKind, UfoPalette> = {
  normal: { main: 0xef5350, dark: 0x8e1c1a, light: 0xffcdd2 },
  charger: { main: 0xffa726, dark: 0xa85a00, light: 0xffe0b2 },
  defender: { main: 0x78909c, dark: 0x37474f, light: 0xcfd8dc },
  sniper: { main: 0x26a69a, dark: 0x00594f, light: 0xb2dfdb },
  drone: { main: 0x76ff03, dark: 0x33691e, light: 0xf1f8e9 },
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
  return { cx: UFO_FACE.cx * k, cy: UFO_FACE.cy * k, r: UFO_FACE.r * k };
}
