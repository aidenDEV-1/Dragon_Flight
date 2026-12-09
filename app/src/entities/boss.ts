import Phaser from 'phaser';
import { ENEMY_SPRITE_SCALE } from '../logic/artScale';
import { GAME_WIDTH } from '../config/constants';
import { TextureKeys } from '../config/keys';
import { applyBossDamage, BOSS, BossDamageResult, BossHealth, BossKind, bossIntervalFactor, bossMaxHp, eyeLaserBusy } from '../logic/boss';
import { updateBossA } from './bossA';
import { updateBossB } from './bossB';
import type { Sprite, World } from './world';

const FIRST_SHOT_DELAY_MS = 600;

export class Boss {
  readonly sprite: Sprite;
  readonly kind: BossKind;
  readonly cycle: number;
  health: BossHealth;
  readonly spawnedAtMs: number;
  phaseStartedAtMs: number;
  /** next-fire times (game ms) per pattern key */
  timers: Record<string, number> = {};
  /** radians (gunship final spiral) */
  spiralAngle = 0;
  /** remaining aimed shots in the current burst (gunship final) */
  burstLeft = 0;
  patrolDir: 1 | -1 = 1;
  /** fortress drones: next spawn time (null until the first wave) */
  nextDroneAtMs: number | null = null;
  /** fortress eye laser: start time of the current/last skill (null = never), and which edge it starts from */
  eyeLaserAtMs: number | null = null;
  eyeFromLeft = true;
  /** false after destroy(): pending telegraphs/beams check this */
  alive = true;

  constructor(world: World, kind: BossKind, cycle: number) {
    this.kind = kind;
    this.cycle = cycle;
    const maxHp = bossMaxHp(cycle);
    this.health = { hp: maxHp, maxHp, phase: 'P1', invulnUntilMs: 0 };
    this.spawnedAtMs = world.now();
    this.phaseStartedAtMs = this.spawnedAtMs;

    this.sprite = world.scene.physics.add.sprite(GAME_WIDTH / 2, BOSS.startY, kind === 'A' ? TextureKeys.BossA : TextureKeys.BossB);
    this.sprite.setDepth(9).setScale(ENEMY_SPRITE_SCALE);
    (this.sprite.body as Phaser.Physics.Arcade.Body).setImmovable(true);
    this.sprite.setBodySize(this.sprite.width * 0.8, this.sprite.height * 0.7, true);
    this.sprite.setVelocity(0, (BOSS.fightY - BOSS.startY) / (BOSS.enterMs / 1000));
  }

  /** fortress eye laser telegraphing or sweeping: no snipers or drones spawn meanwhile */
  eyeLaserBusy(nowMs: number): boolean {
    return this.alive && eyeLaserBusy(this.eyeLaserAtMs, nowMs);
  }

  isEntering(nowMs: number): boolean {
    return nowMs - this.spawnedAtMs < BOSS.enterMs;
  }

  /** Pattern timer: first fire after a short delay, then every intervalMs (shorter in later cycles). */
  due(key: string, intervalMs: number, nowMs: number): boolean {
    if (this.timers[key] === undefined) this.timers[key] = nowMs + FIRST_SHOT_DELAY_MS;
    if (nowMs < this.timers[key]) return false;
    this.timers[key] = nowMs + intervalMs * bossIntervalFactor(this.cycle);
    return true;
  }

  update(world: World, dtMs: number): void {
    const now = world.now();
    if (this.isEntering(now) || this.sprite.y < BOSS.fightY) {
      if (this.sprite.y >= BOSS.fightY) {
        this.sprite.setVelocity(0, 0);
        this.sprite.y = BOSS.fightY;
      }
      return;
    }
    if (this.sprite.body!.velocity.y !== 0) this.sprite.setVelocityY(0);

    switch (this.kind) {
      case 'A':
        updateBossA(world, this, dtMs);
        break;
      case 'B':
        updateBossB(world, this, dtMs);
        break;
    }
    this.sprite.setAlpha(now < this.health.invulnUntilMs && Math.floor(now / 80) % 2 ? 0.5 : 1);
  }

  hit(damage: number, nowMs: number, ignoreInvuln = false): BossDamageResult {
    const r = applyBossDamage(this.health, damage, nowMs, ignoreInvuln);
    this.health = r.health;
    if (r.phaseChanged) {
      this.timers = {};
      this.phaseStartedAtMs = nowMs;
    }
    return r;
  }

  destroy(): void {
    this.alive = false;
    this.sprite.destroy();
  }
}
