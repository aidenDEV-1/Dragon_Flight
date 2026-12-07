import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { extendRay } from '../logic/geometry';
import { type EdgeSide, fireAgeMs, pickEdgeSide, pickLaserSide, pickSniperMode, SNIPER, sniperCapApplies, sniperTimeline } from '../logic/sniper';
import { angleTo, EnemyState, getEnemyState, SniperState, Sprite, World } from './world';

/** Sets the sniper's start position, entry velocity and state. Called from spawnShip. */
export function initSniper(world: World, enemy: Sprite, state: EnemyState): void {
  const mode = pickSniperMode(Math.random());
  let side: EdgeSide = mode === 'edge' ? pickEdgeSide(Math.random()) : 'top';
  // until the 2nd boss appears laser snipers only come from the top; afterwards from any edge
  // (one extra random only then: stubbed sequences stay valid)
  if (mode === 'laser' && !sniperCapApplies(world.bossesDefeated(), world.bossAlive())) side = pickLaserSide(Math.random());

  let start: { x: number; y: number };
  let target: { x: number; y: number };
  if (mode === 'edge' && side === 'left') {
    const y = Phaser.Math.Between(120, 520);
    start = { x: -20, y };
    target = { x: 30, y };
  } else if (mode === 'edge' && side === 'right') {
    const y = Phaser.Math.Between(120, 520);
    start = { x: GAME_WIDTH + 20, y };
    target = { x: GAME_WIDTH - 30, y };
  } else if (mode === 'edge') {
    const x = Phaser.Math.Between(40, GAME_WIDTH - 40);
    start = { x, y: -20 };
    target = { x, y: 50 };
  } else if (side === 'left' || side === 'right') {
    const y = Phaser.Math.Between(120, GAME_HEIGHT - 120);
    start = { x: side === 'left' ? -20 : GAME_WIDTH + 20, y };
    target = { x: side === 'left' ? SNIPER.edgeInset : GAME_WIDTH - SNIPER.edgeInset, y };
  } else if (side === 'bottom') {
    const x = Phaser.Math.Between(60, GAME_WIDTH - 60);
    start = { x, y: GAME_HEIGHT + 20 };
    target = { x, y: GAME_HEIGHT - SNIPER.bottomInset };
  } else {
    const x = Phaser.Math.Between(60, GAME_WIDTH - 60);
    start = { x, y: -20 };
    target = { x, y: SNIPER.edgeInset }; // was 60..140: stay at the edge instead of entering the field
  }

  enemy.setPosition(start.x, start.y);
  const enterSec = SNIPER.enterMs / 1000;
  enemy.setVelocity((target.x - start.x) / enterSec, (target.y - start.y) / enterSec);

  const sniper: SniperState = {
    mode,
    side,
    spawnedAtMs: world.now(),
    target,
    lastPhase: 'enter',
    firedShots: 0,
    aimAngle: null,
    aimSeg: null,
  };
  state.sniper = sniper;
}

export function updateSniper(world: World, enemy: Sprite): void {
  const st = getEnemyState(enemy);
  const sn = st.sniper;
  if (!sn) return;
  const now = world.now();
  const age = now - sn.spawnedAtMs;
  const { phase, shotIndex } = sniperTimeline(age);
  const player = world.player;

  if (phase !== sn.lastPhase) {
    // body.reset snaps sprite and body together (setPosition alone lets the body drift a pixel)
    if (sn.lastPhase === 'enter') (enemy.body as Phaser.Physics.Arcade.Body).reset(sn.target.x, sn.target.y);

    if (phase === 'align') {
      enemy.setVelocity(0, 0);
      if (sn.mode === 'edge') {
        // line up with the player's column (top) or row (sides)
        const alignSec = SNIPER.alignMs / 1000;
        if (sn.side === 'top') enemy.setVelocityX((player.x - enemy.x) / alignSec);
        else enemy.setVelocityY((player.y - enemy.y) / alignSec);
      }
    } else if (phase === 'telegraph') {
      enemy.setVelocity(0, 0);
      let angle: number;
      if (sn.mode === 'edge') angle = sn.side === 'top' ? Math.PI / 2 : sn.side === 'left' ? 0 : Math.PI;
      else angle = angleTo(enemy, player);
      // aim is locked at telegraph start so the player can dodge it
      sn.aimAngle = angle;
      sn.aimSeg = extendRay(enemy.x, enemy.y, angle);
      const id = st.spawnId;
      world.hazards.addTelegraph(sn.aimSeg, now + SNIPER.telegraphMs, () => enemy.active && getEnemyState(enemy).spawnId === id);
      enemy.setRotation(angle - Math.PI / 2);
    } else if (phase === 'leave') {
      const v = SNIPER.exitSpeed;
      if (sn.side === 'left') enemy.setVelocity(-v, 0);
      else if (sn.side === 'right') enemy.setVelocity(v, 0);
      else if (sn.side === 'bottom') enemy.setVelocity(0, v);
      else enemy.setVelocity(0, -v);
    } else if (phase === 'cooldown') {
      enemy.setVelocity(0, 0);
    }
    sn.lastPhase = phase;
  }

  if (sn.firedShots <= shotIndex && shotIndex < SNIPER.shots && age >= fireAgeMs(shotIndex) && sn.aimAngle !== null && sn.aimSeg) {
    if (sn.mode === 'laser') {
      world.hazards.addBeam(sn.aimSeg, SNIPER.laserHalfWidth, now, now + SNIPER.laserMs);
    } else {
      world.fireEnemyBullet({ x: enemy.x, y: enemy.y, angleRad: sn.aimAngle, speed: SNIPER.bulletSpeed, size: 'small' });
    }
    sn.firedShots = shotIndex + 1;
  }
}
