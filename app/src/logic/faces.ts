// Photo faces in the UFO window. Pure: must not import phaser.

/** Texture key for a base enemy texture with face `face` (0 = the drawn alien, keeps the base key). */
export function faceTextureKey(baseKey: string, face: number): string {
  return face <= 0 ? baseKey : `${baseKey}@${face}`;
}

/** Face for a new enemy: 0 (alien) when there are no photos, otherwise a photo 1..count; r in [0, 1). */
export function pickFaceIndex(r: number, count: number): number {
  if (count <= 0) return 0;
  return 1 + Math.min(count - 1, Math.floor(r * count));
}

/** game registry key: how many photo faces were baked (0 = alien only) */
export const FACE_COUNT_KEY = 'faceCount';

/** Centered square crop of a w x h image (object-fit: cover into a circle). */
export function coverCrop(w: number, h: number): { sx: number; sy: number; size: number } {
  const size = Math.min(w, h);
  return { sx: (w - size) / 2, sy: (h - size) / 2, size };
}
