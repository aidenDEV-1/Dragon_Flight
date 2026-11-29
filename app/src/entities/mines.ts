import { MINE, mineCount, placeMine } from '../logic/mines';
import type { World } from './world';

/** Adds `count` mine zones (default: mineCount(pressure)). Also used by the fortress boss. */
export function spawnMines(world: World, count?: number): void {
  const p = world.difficulty().pressure;
  const n = count ?? mineCount(p);
  for (let i = 0; i < n; i += 1) {
    const pos = placeMine(Math.random, world.player, p);
    world.hazards.addMine(pos.x, pos.y, MINE.radius, world.now() + MINE.warnMs);
  }
}
