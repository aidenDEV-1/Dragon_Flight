import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import type { Boss } from './boss';
import { spawnShip } from './enemies';
import { angleTo, World } from './world';

const BOSS_A = {
  // patrol edge: max(patrolMinX, half the boss's on-screen width) from each side
  patrolMinX: 80,
  patrolSpeed: 80,
  finalPatrolSpeed: 140,
  fanMs: { P1: 1400, P2: 1200 },
  fanCount: 5,
  fanStepDeg: 15,
  ringMs: 2500,
  ringCount: 16,
  ringSpeedMul: 0.8,
  /** FINAL (rage): the small ring plus a ring of big bullets, slower so the two rings separate */
  bigRingCount: 8,
  bigRingSpeedMul: 0.6,
  spiralMs: 120,
  spiralStepDeg: 17,
  spiralSpeedMul: 0.9,
  burstMs: 2000,
  burstShots: 3,
  burstGapMs: 120,
  burstSpeedMul: 1.3,
  summonMs: { P2: 6000, FINAL: 5000 },
  summonOffsetX: 65, // x1.3 with the bigger boss art
} as const;

const DEG = Math.PI / 180;

/** Gunship: bullet-hell patterns that intensify per phase. */
export function updateBossA(world: World, boss: Boss, _dtMs: number): void {
  const now = world.now();
  const s = boss.sprite;
  const phase = boss.health.phase;
  const spd = world.difficulty().enemyBulletSpeed;
  const muzzle = { x: s.x, y: s.y + boss.mouthOffsetY };
  const fire = (angleRad: number, speed: number, size: 'small' | 'large' = 'small') =>
    world.fireEnemyBullet({ x: muzzle.x, y: muzzle.y, angleRad, speed, size });
  const ring = (count: number, speed: number, size: 'small' | 'large', offset = Math.random() * ((2 * Math.PI) / count)) => {
    for (let i = 0; i < count; i += 1) fire(offset + i * ((2 * Math.PI) / count), speed, size);
  };

  // patrol left/right; the edge keeps the wings on screen
  const edge = Math.max(BOSS_A.patrolMinX, s.displayWidth / 2);
  const speed = phase === 'FINAL' ? BOSS_A.finalPatrolSpeed : BOSS_A.patrolSpeed;
  if (s.x <= edge) boss.patrolDir = 1;
  else if (s.x >= GAME_WIDTH - edge) boss.patrolDir = -1;
  s.setVelocity(boss.patrolDir * speed, 0);

  const base = angleTo(muzzle, world.player);

  if (phase === 'P1' || phase === 'P2') {
    if (boss.due('fan', BOSS_A.fanMs[phase], now)) {
      for (let i = 0; i < BOSS_A.fanCount; i += 1) fire(base + (i - (BOSS_A.fanCount - 1) / 2) * BOSS_A.fanStepDeg * DEG, spd);
    }
  }

  if (phase === 'P2') {
    if (boss.due('ring', BOSS_A.ringMs, now)) ring(BOSS_A.ringCount, spd * BOSS_A.ringSpeedMul, 'small');
    if (boss.due('summon', BOSS_A.summonMs.P2, now)) {
      spawnShip(world, 'normal', { x: s.x - BOSS_A.summonOffsetX, y: s.y + 39 });
      spawnShip(world, 'normal', { x: s.x + BOSS_A.summonOffsetX, y: s.y + 39 });
    }
  }

  if (phase === 'FINAL') {
    if (boss.due('ring', BOSS_A.ringMs, now)) {
      ring(BOSS_A.ringCount, spd * BOSS_A.ringSpeedMul, 'small');
      ring(BOSS_A.bigRingCount, spd * BOSS_A.bigRingSpeedMul, 'large');
    }
    if (boss.due('spiral', BOSS_A.spiralMs, now)) {
      fire(boss.spiralAngle, spd * BOSS_A.spiralSpeedMul);
      fire(boss.spiralAngle + Math.PI, spd * BOSS_A.spiralSpeedMul);
      boss.spiralAngle = Phaser.Math.Angle.Wrap(boss.spiralAngle + BOSS_A.spiralStepDeg * DEG);
    }
    if (boss.due('burst', BOSS_A.burstMs, now)) boss.burstLeft = BOSS_A.burstShots;
    if (boss.burstLeft > 0 && boss.due('burstShot', BOSS_A.burstGapMs, now)) {
      fire(base, spd * BOSS_A.burstSpeedMul);
      boss.burstLeft -= 1;
    }
    if (boss.due('summon', BOSS_A.summonMs.FINAL, now)) {
      spawnShip(world, 'charger', { x: s.x - BOSS_A.summonOffsetX, y: s.y + 39 });
      spawnShip(world, 'charger', { x: s.x + BOSS_A.summonOffsetX, y: s.y + 39 });
    }
  }
}
