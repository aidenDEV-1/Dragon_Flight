import { bossIntervalFactor } from '../logic/boss';
import { capsuleXs, fanVelocity, WAXBALL, waxAttackAt, waxAttackMs, waxDriftBounds, type WaxAttack } from '../logic/waxball';
import type { Boss } from './boss';
import type { World } from './world';

/** Waxball: slow drift; one attack at a time, in the phase's order, then a pause. */
export function updateBossW(world: World, boss: Boss, _dtMs: number): void {
  const s = boss.sprite;
  const { min, max } = waxDriftBounds();
  if (s.x <= min) boss.patrolDir = 1;
  else if (s.x >= max) boss.patrolDir = -1;
  s.setVelocity(boss.patrolDir * WAXBALL.drift.speed, 0);

  const now = world.now();
  // also after a phase change: Boss.hit() clears the timers
  if (boss.timers.waxNext === undefined) boss.timers.waxNext = now + WAXBALL.firstAttackMs;
  if (now < boss.timers.waxNext) return;
  const phase = boss.health.phase;
  const kind = waxAttackAt(phase, boss.waxIndex);
  boss.waxIndex += 1;
  startWaxAttack(world, boss, kind);
  boss.timers.waxNext = now + (waxAttackMs(kind, phase) + WAXBALL.gapMs[phase]) * bossIntervalFactor(boss.cycle);
}

function startWaxAttack(world: World, boss: Boss, kind: WaxAttack): void {
  if (kind === 'fan') shellFan(world, boss);
  else if (kind === 'capsule') waxCapsules(world, boss);
  // 'press' and 'ball': T05 (until then the turn is a pause)
}

/** 5 pink lines from the mouth, then volleys of 5 spinning shards along them */
function shellFan(world: World, boss: Boss): void {
  const F = WAXBALL.fan;
  const now = world.now();
  const o = { x: boss.sprite.x, y: boss.sprite.y + boss.mouthOffsetY };
  const alive = () => boss.alive;
  const fireAt = now + F.telegraphMs;
  for (const a of F.angles) {
    world.hazards.addTelegraph({ x1: o.x, y1: o.y, x2: o.x + Math.sin(a) * F.lineLen, y2: o.y + Math.cos(a) * F.lineLen }, fireAt, alive, F.color);
  }
  for (let j = 0; j < F.volleys[boss.health.phase]; j += 1) {
    world.wax.at(fireAt + j * F.volleyGapMs, () => {
      for (const a of F.angles) {
        const v = fanVelocity(a);
        world.wax.fireShard(o.x, o.y, v.vx, v.vy);
      }
    }, alive);
  }
}

/** capsules drop toward the player's x, hang, blink twice and split */
function waxCapsules(world: World, boss: Boss): void {
  const C = WAXBALL.capsule;
  const phase = boss.health.phase;
  const s = boss.sprite;
  const fromY = s.y + boss.mouthOffsetY;
  for (const x of capsuleXs(world.player.x, C.count[phase])) {
    world.wax.dropCapsule(s.x, fromY, x, fromY + C.dropPx, world.now(), C.pieces[phase]);
  }
}
