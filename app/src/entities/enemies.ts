import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { TextureKeys } from '../config/keys';
import { beforeSecondBoss } from '../logic/difficulty';
import { CHARGER, clampToDownCone, createDefenderShield, earlyChargerStep, defenderFireAtOnBreak, type ShipKind, defenderVolleyHit, DEFENDER, enemyHp, ENEMY_STATS, fanAngles, normalEnemyHp, steerHeading } from '../logic/enemyStats';
import { initSniper, updateSniper } from './sniper';
import { updateDrone } from './drones';
import { angleTo, EnemyState, getEnemyState, Sprite, World } from './world';

/** Every ship kind (mines are hazard zones, see entities/mines.ts). */
export type SpawnableShip = ShipKind;

let spawnCounter = 0;

/** index = shield blocks left (0 = broken) */
const DEFENDER_TEXTURES = [
  TextureKeys.EnemyDefenderBroken, TextureKeys.EnemyDefenderS1, TextureKeys.EnemyDefenderS2, TextureKeys.EnemyDefender,
] as const;

const TEXTURES: Record<SpawnableShip, string> = {
  normal: TextureKeys.Enemy,
  charger: TextureKeys.EnemyCharger,
  defender: TextureKeys.EnemyDefender,
  sniper: TextureKeys.EnemySniper,
  drone: TextureKeys.EnemyDrone,
};

function defaultPosition(kind: SpawnableShip): { x: number; y: number } {
  switch (kind) {
    case 'normal':
      return { x: Phaser.Math.Between(30, GAME_WIDTH - 30), y: -30 };
    case 'charger':
      return { x: Math.random() < 0.5 ? 20 : GAME_WIDTH - 20, y: -20 };
    case 'defender':
      return { x: Phaser.Math.Between(50, GAME_WIDTH - 50), y: -40 };
    case 'sniper':
      return { x: Phaser.Math.Between(60, GAME_WIDTH - 60), y: -20 }; // initSniper repositions
    case 'drone':
      return { x: GAME_WIDTH / 2, y: 100 }; // always spawned with an explicit position
  }
}

export function spawnShip(world: World, kind: SpawnableShip, at?: { x: number; y: number }): Sprite | null {
  const enemy = world.enemies.get() as Sprite | null;
  if (!enemy) return null;

  // Pooled sprites keep the previous enemy's texture/rotation/tint/data: reset everything.
  const pos = at ?? defaultPosition(kind);
  enemy.enableBody(true, pos.x, pos.y, true, true);
  enemy.setTexture(TEXTURES[kind]);
  enemy.setBodySize(enemy.width, enemy.height, true);
  enemy.setRotation(0).setAngularVelocity(0).clearTint().setAlpha(1);

  const now = world.now();
  const d = world.difficulty();
  const state: EnemyState = {
    kind,
    spawnId: ++spawnCounter,
    // normal: by boss stage (1/2/3/4); other kinds still scale with pressure (charger capped at 2)
    hp: kind === 'normal' ? normalEnemyHp(world.bossesDefeated(), world.bossAlive(), world.sinceBossKillMs()) : enemyHp(kind, d.baseEnemyHp),
    nextFireAtMs: Infinity,
    heading: 0,
    speed: 0,
    chargerLock: null,
    shield: null,
    sniper: null,
    drone: null,
  };

  if (kind === 'normal') {
    enemy.setVelocity(0, d.enemySpeed * ENEMY_STATS.normal.speedMul);
    state.nextFireAtMs = now + Phaser.Math.Between(400, d.enemyFireIntervalMs);
  } else if (kind === 'charger') {
    const early = beforeSecondBoss(world.bossesDefeated(), world.bossAlive());
    state.chargerLock = early ? 'homing' : null;
    const aim = angleTo(enemy, world.player);
    state.heading = early ? clampToDownCone(aim) : aim;
    state.speed = d.enemySpeed * ENEMY_STATS.charger.speedMul;
    enemy.setVelocity(Math.cos(state.heading) * state.speed, Math.sin(state.heading) * state.speed);
    enemy.setRotation(state.heading - Math.PI / 2);
  } else if (kind === 'sniper') {
    initSniper(world, enemy, state);
  } else if (kind === 'drone') {
    enemy.setVelocity(0, 0); // follows its fortress slot in updateDrone
  } else {
    enemy.setVelocity(0, d.enemySpeed * ENEMY_STATS.defender.speedMul);
    state.shield = createDefenderShield(d.pressure); // spawn pressure >= 4.0: 2 body hits + instant 5-way on break
    state.nextFireAtMs = now + DEFENDER.chargeMs;
  }

  enemy.setData('state', state);
  return enemy;
}

export function updateEnemy(world: World, enemy: Sprite, dtMs: number): void {
  const st = getEnemyState(enemy);
  const now = world.now();
  const d = world.difficulty();

  switch (st.kind) {
    case 'normal':
      if (enemy.y >= 0 && now >= st.nextFireAtMs) {
        world.fireEnemyBullet({ x: enemy.x, y: enemy.y + 14, angleRad: angleTo(enemy, world.player), speed: d.enemyBulletSpeed, size: 'small' });
        st.nextFireAtMs = now + d.enemyFireIntervalMs;
      }
      break;
    case 'charger': {
      if (st.chargerLock) {
        // before the 2nd boss: down-cone homing; a dodge (player outside the cone) releases it to fall straight down
        const r = earlyChargerStep(st.heading, st.chargerLock, enemy, world.player, dtMs);
        st.heading = r.heading;
        st.chargerLock = r.lock;
      } else if (enemy.y < world.player.y - CHARGER.stopSteerAboveMarginPx) {
        // from the 2nd boss on: weak homing until it reaches the player's height, then fly straight past
        st.heading = steerHeading(st.heading, angleTo(enemy, world.player), (CHARGER.turnRadPerSec * dtMs) / 1000);
      }
      const maxSpeed = d.enemySpeed * ENEMY_STATS.charger.speedMul * CHARGER.maxSpeedMul;
      st.speed = Math.min(maxSpeed, st.speed + (CHARGER.accel * dtMs) / 1000);
      enemy.setVelocity(Math.cos(st.heading) * st.speed, Math.sin(st.heading) * st.speed);
      enemy.setRotation(st.heading - Math.PI / 2); // texture points down
      break;
    }
    case 'defender': {
      const enraged = !!st.shield && !st.shield.up;
      const chargeMs = enraged ? DEFENDER.rageChargeMs : DEFENDER.chargeMs;
      if (enemy.y < 0) {
        st.nextFireAtMs = now + chargeMs; // the charge only starts once it is on screen
        break;
      }
      if (now >= st.nextFireAtMs) {
        const aim = angleTo(enemy, world.player);
        for (const a of fanAngles(enraged ? DEFENDER.rageShots : DEFENDER.shots, aim, DEFENDER.spreadDeg)) {
          world.fireEnemyBullet({ x: enemy.x, y: enemy.y + 20, angleRad: a, speed: d.enemyBulletSpeed * DEFENDER.bulletSpeedMul, size: 'large' });
        }
        st.nextFireAtMs = now + chargeMs;
      }
      break;
    }
    case 'sniper':
      updateSniper(world, enemy);
      break;
    case 'drone':
      updateDrone(world, enemy, dtMs);
      break;
    default:
      break;
  }
}

/** Applies a player bullet hit. Returns true when the enemy died (GameScene handles the kill). */
export function onEnemyBulletHit(world: World, enemy: Sprite, baseDamage = 1, volleyId?: number): boolean {
  const st = getEnemyState(enemy);
  if (st.shield) {
    // defender: volley-counted blocks, then body hits; hp is not used
    const r = defenderVolleyHit(st.shield, volleyId);
    if (!r.counted) return false;
    st.shield = r.shield;
    enemy.setTexture(DEFENDER_TEXTURES[st.shield.hitsLeft]); // ring fades per block; same size keeps the body
    if (r.shieldBroke) st.nextFireAtMs = defenderFireAtOnBreak(world.now(), st.nextFireAtMs, st.shield.bodyHitsLeft); // tough: 5-way right away
    if (r.dead) return true;
    enemy.setTintFill(0xffffff);
    world.scene.time.delayedCall(50, () => {
      if (enemy.active) enemy.clearTint();
    });
    return false;
  }
  st.hp -= baseDamage;
  if (st.hp <= 1e-6) return true;

  enemy.setTintFill(0xffffff);
  world.scene.time.delayedCall(50, () => {
    if (enemy.active) enemy.clearTint();
  });
  return false;
}
