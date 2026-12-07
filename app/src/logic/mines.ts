// Pure: must not import phaser.
import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';

export const MINE = {
  radius: 50,
  warnMs: 1000,
  nearPlayerPx: 90,
  // keep zones inside the field (40px margin) and below the HUD
  minX: 40,
  maxX: GAME_WIDTH - 40,
  minY: 120,
  maxY: GAME_HEIGHT - 60,
  flashMs: 200,
} as const;

export function mineCount(pressure: number): number {
  const p = Math.max(0, Number.isFinite(pressure) ? pressure : 0);
  return Math.min(3, 1 + Math.floor(Math.max(0, p - 2) / 1.2));
}

export function nearPlayerChance(pressure: number): number {
  const p = Math.max(0, Number.isFinite(pressure) ? pressure : 0);
  return Math.min(0.7, 0.15 * p);
}

/** `rand` is called 3 times in order: near-roll, x-roll, y-roll. */
export function placeMine(rand: () => number, player: { x: number; y: number }, pressure: number): { x: number; y: number } {
  const near = rand() < nearPlayerChance(pressure);
  let x: number;
  let y: number;
  if (near) {
    x = player.x + (rand() * 2 - 1) * MINE.nearPlayerPx;
    y = player.y + (rand() * 2 - 1) * MINE.nearPlayerPx;
  } else {
    x = MINE.minX + rand() * (MINE.maxX - MINE.minX);
    y = MINE.minY + rand() * (MINE.maxY - MINE.minY);
  }
  return {
    x: Math.min(MINE.maxX, Math.max(MINE.minX, x)),
    y: Math.min(MINE.maxY, Math.max(MINE.minY, y)),
  };
}
