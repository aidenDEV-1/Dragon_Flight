import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { BOSS_B_EYE_LASER, BOSS_B_LASER, eyeSweepX, pickSecondColumn } from '../logic/boss';
import type { Segment } from '../logic/geometry';
import type { Boss } from './boss';
import { spawnShip } from './enemies';
import { spawnMines } from './mines';
import { spawnDrones } from './drones';
import { DRONE } from '../logic/drones';
import { angleTo, World } from './world';

const BOSS_B = {
  // ±100 around the center (was fixed to the old 480px field)
  driftMinX: GAME_WIDTH / 2 - 100,
  driftMaxX: GAME_WIDTH / 2 + 100,
  driftSpeed: 30,
  columnsMs: 3000,
  minesMs: 4000,
  minesCount: 3,
  summonDefenderMs: 7000,
  crossMs: 3500,
  missileMs: 1800,
  missileSpeed: 150,
  missileHomingMs: 3000,
  missileTurnRadPerSec: 1.5,
} as const;

/** Fortress: telegraphed area attacks (lasers, eye laser sweep, mine volleys, cross sweeps, homing missiles). */
export function updateBossB(world: World, boss: Boss, _dtMs: number): void {
  const now = world.now();
  const s = boss.sprite;
  const phase = boss.health.phase;
  const player = world.player;

  // slow drift
  if (s.x <= BOSS_B.driftMinX) boss.patrolDir = 1;
  else if (s.x >= BOSS_B.driftMaxX) boss.patrolDir = -1;
  s.setVelocity(boss.patrolDir * BOSS_B.driftSpeed, 0);

  const eyeBusy = boss.eyeLaserBusy(now);

  // sniper drones: 2 at the start, then +1 every 8s while the fortress lives (max 6, exact 8s — not cycle-scaled);
  // a wave due during the eye laser waits until it ends
  if (boss.nextDroneAtMs === null) {
    spawnDrones(world, boss, DRONE.initialCount);
    boss.nextDroneAtMs = now + DRONE.spawnIntervalMs;
  } else if (now >= boss.nextDroneAtMs && !eyeBusy) {
    spawnDrones(world, boss, 1);
    boss.nextDroneAtMs = now + DRONE.spawnIntervalMs;
  }

  // telegraph then beam; both are cancelled if the boss dies before the beam fires
  const alive = () => boss.alive;
  const laser = (seg: Segment) => {
    world.hazards.addTelegraph(seg, now + BOSS_B_LASER.telegraphMs, alive);
    world.hazards.addBeam(seg, BOSS_B_LASER.halfWidth, now + BOSS_B_LASER.telegraphMs, now + BOSS_B_LASER.telegraphMs + BOSS_B_LASER.beamMs, undefined, alive);
  };
  const column = (x: number) => laser({ x1: x, y1: 0, x2: x, y2: GAME_HEIGHT });

  // eye laser (every phase): telegraph both ends of the sweep, then a thick beam from the eye sweeps across.
  // The fortress's other attacks (columns, mines, summons, cross, missiles) wait while it runs.
  const eye = BOSS_B_EYE_LASER;
  if (boss.timers.eye === undefined) boss.timers.eye = now + eye.firstDelayMs; // also after each phase change
  if (!eyeBusy && now >= boss.timers.eye) {
    boss.timers.eye = now + eye.everyMs;
    boss.eyeLaserAtMs = now;
    const fromLeft = player.x < GAME_WIDTH / 2; // start on the player's side: run to the far third, or dash through
    boss.eyeFromLeft = fromLeft;
    const fireAt = now + eye.telegraphMs;
    const beamTo = (t: number): Segment => ({ x1: s.x, y1: s.y, x2: eyeSweepX(fromLeft, t), y2: GAME_HEIGHT });
    world.hazards.addTelegraph(beamTo(0), fireAt, alive, undefined, () => beamTo(0));
    world.hazards.addTelegraph(beamTo(1), fireAt, alive, undefined, () => beamTo(1));
    world.hazards.addBeam(beamTo(0), eye.halfWidth, fireAt, fireAt + eye.sweepMs, 0xff1744, alive, (t) => beamTo((t - fireAt) / eye.sweepMs));
  }
  if (boss.eyeLaserBusy(now)) return; // nothing else fires while the eye laser runs

  if (phase === 'P1' || phase === 'P2') {
    if (boss.due('columns', BOSS_B.columnsMs, now)) {
      const x1 = player.x;
      column(x1);
      column(pickSecondColumn(Math.random, x1));
    }
  }

  if (phase === 'P2') {
    if (boss.due('mines', BOSS_B.minesMs, now)) spawnMines(world, BOSS_B.minesCount);
    if (boss.due('summon', BOSS_B.summonDefenderMs, now)) spawnShip(world, 'defender', { x: s.x, y: s.y + 52 });
  }

  if (phase === 'FINAL') {
    if (boss.due('cross', BOSS_B.crossMs, now)) {
      laser({ x1: 0, y1: player.y, x2: GAME_WIDTH, y2: player.y });
      column(player.x);
    }
    if (boss.due('missile', BOSS_B.missileMs, now)) {
      const from = { x: s.x, y: s.y + 39 };
      world.fireEnemyBullet({
        ...from,
        angleRad: angleTo(from, player),
        speed: BOSS_B.missileSpeed,
        size: 'missile',
        homing: { durationMs: BOSS_B.missileHomingMs, turnRadPerSec: BOSS_B.missileTurnRadPerSec },
      });
    }
  }
}
