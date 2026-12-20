import { WAXBALL, waxDriftBounds } from '../logic/waxball';
import type { Boss } from './boss';
import type { World } from './world';

/** Waxball: slow drift around the centre (attacks: T04 / T05). */
export function updateBossW(_world: World, boss: Boss, _dtMs: number): void {
  const s = boss.sprite;
  const { min, max } = waxDriftBounds();
  if (s.x <= min) boss.patrolDir = 1;
  else if (s.x >= max) boss.patrolDir = -1;
  s.setVelocity(boss.patrolDir * WAXBALL.drift.speed, 0);
}
