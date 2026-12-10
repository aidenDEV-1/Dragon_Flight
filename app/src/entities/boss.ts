import Phaser from 'phaser';
import { ENEMY_SPRITE_SCALE } from '../logic/artScale';
import { GAME_WIDTH } from '../config/constants';
import { BOSS_BLOOD_KEYS, TextureKeys } from '../config/keys';
import { faceBlend, faceDamageStage } from '../logic/bossGore';
import { BOSS_ART, bossArtScale, bossHitShape, bossMouthOffsetY, FALLBACK_MOUTH_Y, type BossHitShape } from '../logic/bossArt';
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
  /** true when the dragon art is loaded (app/src/assets/boss/boss-dragon.png); false = the old drawn boss */
  readonly dragon: boolean;
  /** world px from the sprite centre to where shots / the eye laser start (the dragon's mouth) */
  readonly mouthOffsetY: number;
  /** highest face damage stage reached (0..3); every boss tracks it (fountain size), only the dragon shows face blood */
  faceStage: 0 | 1 | 2 | 3 = 0;
  /** dragon face blood overlays (boss-dragon-blood-1..4), stacked over the sprite; empty without the files */
  readonly faceLayers: Phaser.GameObjects.Image[] = [];
  private readonly scene: Phaser.Scene;
  /** false after destroy(): pending telegraphs/beams check this */
  alive = true;

  constructor(world: World, kind: BossKind, cycle: number) {
    this.kind = kind;
    this.cycle = cycle;
    const maxHp = bossMaxHp(cycle);
    this.health = { hp: maxHp, maxHp, phase: 'P1', invulnUntilMs: 0 };
    this.spawnedAtMs = world.now();
    this.phaseStartedAtMs = this.spawnedAtMs;

    this.dragon = world.scene.textures.exists(TextureKeys.BossDragon);
    const key = this.dragon ? TextureKeys.BossDragon : kind === 'A' ? TextureKeys.BossA : TextureKeys.BossB;
    this.sprite = world.scene.physics.add.sprite(GAME_WIDTH / 2, BOSS.startY, key);
    this.sprite.setDepth(9).setScale(this.dragon ? bossArtScale(kind) : ENEMY_SPRITE_SCALE);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setImmovable(true);
    if (this.dragon) {
      const b = BOSS_ART.body; // texture px (Arcade scales it with the sprite)
      body.setSize(b.w, b.h, false);
      body.setOffset(b.x, b.y);
    } else {
      this.sprite.setBodySize(this.sprite.width * 0.8, this.sprite.height * 0.7, true);
    }
    this.mouthOffsetY = this.dragon ? bossMouthOffsetY(kind) : FALLBACK_MOUTH_Y[kind];
    this.sprite.setVelocity(0, (BOSS.fightY - BOSS.startY) / (BOSS.enterMs / 1000));
    this.scene = world.scene;
    if (this.dragon && BOSS_BLOOD_KEYS.every((k) => world.scene.textures.exists(k))) {
      for (const key of BOSS_BLOOD_KEYS) {
        this.faceLayers.push(world.scene.add.image(this.sprite.x, this.sprite.y, key).setScale(this.sprite.scaleX).setDepth(9).setAlpha(0));
      }
      // after the physics step moved the sprite, so the overlays never lag a frame behind
      world.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncFace, this);
    }
  }

  /** Overlays follow the sprite; alphas from the hp ratio (continuous), times the sprite's own alpha (invulnerable blink). */
  private syncFace(): void {
    if (!this.alive || this.faceLayers.length === 0) return;
    const { lo, hi, t } = faceBlend(this.health.hp, this.health.maxHp);
    const a = this.sprite.alpha;
    this.faceLayers.forEach((img, i) => {
      img.setPosition(this.sprite.x, this.sprite.y);
      img.setAlpha((i === lo ? 1 : i === hi ? t : 0) * a);
    });
  }

  /** Raises faceStage when the hp ratio crosses 75/50/25% (may skip stages). Returns true when it went up. */
  updateFace(): boolean {
    const next = faceDamageStage(this.health.hp, this.health.maxHp);
    if (next <= this.faceStage) return false;
    this.faceStage = next;
    return true;
  }

  /** world point of a face texture row (dragon); the sprite centre for the drawn boss */
  facePoint(texY: number): { x: number; y: number } {
    if (!this.dragon) return { x: this.sprite.x, y: this.sprite.y };
    const k = bossArtScale(this.kind);
    return { x: this.sprite.x, y: this.sprite.y + (texY - BOSS_ART.textureHeight / 2) * k };
  }

  /** dragon: the chest triangle + head circle in world px; null for the drawn boss (its body box is the shape) */
  hitShape(): BossHitShape | null {
    return this.dragon ? bossHitShape(this.kind, this.sprite.x, this.sprite.y) : null;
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
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncFace, this);
    this.faceLayers.forEach((img) => img.destroy());
    this.faceLayers.length = 0;
    this.sprite.destroy();
  }
}
