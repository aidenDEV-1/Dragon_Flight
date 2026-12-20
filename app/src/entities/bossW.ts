import { bossIntervalFactor } from '../logic/boss';
import { ballLaunch, capsuleXs, fanVelocity, pressSegments, WAXBALL, waxAttackAt, waxAttackMs, waxDriftBounds, type WaxAttack } from '../logic/waxball';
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
  else if (kind === 'press') pressWaves(world, boss);
  else bouncingBall(world, boss);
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

/** the boss flattens; two waves, the first with a gap on the left, the next on the right, each warned in pink */
function pressWaves(world: World, boss: Boss): void {
  const P = WAXBALL.press;
  const phase = boss.health.phase;
  const now = world.now();
  boss.pressAtMs = now; // Boss.syncWax squashes the drawing (pressSquash)
  const y = boss.sprite.y + P.startDy;
  const alive = () => boss.alive;
  P.gaps.forEach((gapX, j) => {
    const at = now + P.firstAtMs + j * P.waveGapMs;
    const segs = pressSegments(gapX, P.gapHalf[phase]);
    world.wax.warnPress(segs, y, at - P.warnMs, at, alive);
    world.wax.at(at, () => world.wax.sendWave(segs, y, P.speed[phase]), alive);
  });
}

/** one diagonal shot toward the player's side; it bounces off the side walls and grows */
function bouncingBall(world: World, boss: Boss): void {
  const B = WAXBALL.ball;
  if (world.wax.count('ball') >= B.maxAlive[boss.health.phase]) return;
  const s = boss.sprite;
  const v = ballLaunch(s.x, world.player.x);
  world.wax.launchBall(s.x, s.y + boss.mouthOffsetY, v.vx, v.vy, B.radius0);
}
