// Pure rules: must not import phaser.

export const DRONE = {
  initialCount: 2,
  spawnIntervalMs: 8000,
  maxCount: 6,
  fireIntervalMs: 4000,
  firstShotDelayMs: 1200,
  /** per-slot offset of the first shot so drones fire alternately */
  staggerMs: 667,
  bulletSpeed: 330,
  /** how fast a drone catches up with its slot (fraction per second, clamped to 1 per frame) */
  followPerSec: 8,
  /** offsets from the fortress centre (140x80 texture); fortress drifts x 140..340 so every slot stays on screen */
  slots: [
    { x: -95, y: -10 },
    { x: 95, y: -10 },
    { x: -70, y: 45 },
    { x: 70, y: 45 },
    { x: -125, y: 35 },
    { x: 125, y: 35 },
  ],
} as const;

/** Lowest slot index not in `used` (null when all DRONE.maxCount slots are taken). */
export function freeDroneSlot(used: readonly number[]): number | null {
  for (let i = 0; i < DRONE.maxCount; i += 1) if (!used.includes(i)) return i;
  return null;
}

export function droneFirstShotAt(spawnMs: number, slot: number): number {
  return spawnMs + DRONE.firstShotDelayMs + slot * DRONE.staggerMs;
}
