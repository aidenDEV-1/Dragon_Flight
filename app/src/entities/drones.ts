import type { Boss } from './boss';
import { ENEMY_ART_SCALE } from '../logic/artScale';
import { spawnShip } from './enemies';
import { DRONE, droneFirstShotAt, freeDroneSlot } from '../logic/drones';
import { angleTo, getEnemyState, Sprite, World } from './world';

function activeDrones(world: World): Sprite[] {
  return (world.enemies.getChildren() as Sprite[]).filter((e) => e.active && getEnemyState(e).kind === 'drone');
}

/** Adds up to `count` drones in free slots around the fortress. */
export function spawnDrones(world: World, boss: Boss, count: number): void {
  const now = world.now();
  for (let i = 0; i < count; i += 1) {
    const slot = freeDroneSlot(activeDrones(world).map((e) => getEnemyState(e).drone?.slot ?? -1));
    if (slot === null) return;
    const off = DRONE.slots[slot];
    const e = spawnShip(world, 'drone', { x: boss.sprite.x + off.x * ENEMY_ART_SCALE, y: boss.sprite.y + off.y * ENEMY_ART_SCALE });
    if (!e) return;
    const st = getEnemyState(e);
    st.drone = { slot, anchor: boss.sprite };
    st.nextFireAtMs = droneFirstShotAt(now, slot);
  }
}

/** Follows its slot beside the fortress, turns toward the ship and fires a straight magenta shot (no telegraph). */
export function updateDrone(world: World, enemy: Sprite, dtMs: number): void {
  const st = getEnemyState(enemy);
  const d = st.drone;
  if (!d) return;
  if (!d.anchor.active) {
    enemy.disableBody(true, true); // boss gone: vanish without kill credit
    return;
  }
  const off = DRONE.slots[d.slot];
  const k = Math.min(1, (DRONE.followPerSec * dtMs) / 1000);
  enemy.setPosition(enemy.x + (d.anchor.x + off.x * ENEMY_ART_SCALE - enemy.x) * k, enemy.y + (d.anchor.y + off.y * ENEMY_ART_SCALE - enemy.y) * k);
  const aim = angleTo(enemy, world.player);
  enemy.setRotation(aim - Math.PI / 2);
  const now = world.now();
  if (now >= st.nextFireAtMs) {
    world.fireEnemyBullet({ x: enemy.x, y: enemy.y, angleRad: aim, speed: DRONE.bulletSpeed, size: 'drone' });
    st.nextFireAtMs = now + DRONE.fireIntervalMs;
  }
}
