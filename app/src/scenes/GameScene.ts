import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SceneKeys, TextureKeys } from '../config/keys';
import { DifficultyParams, getDifficulty, kindWeights, pickKind, unlockedKinds, type EnemyKind } from '../logic/difficulty';
import { onEnemyBulletHit, spawnShip, updateEnemy, type SpawnableShip } from '../entities/enemies';
import { HazardLayer } from '../entities/hazards';
import type { EnemyBulletSpec, World } from '../entities/world';
import { applyHit, isInvincible } from '../logic/playerHealth';
import { createRunState, RunState } from '../logic/runState';
import { applyPowerup, pickPowerupKind, PowerupKind, shouldDropPowerup } from '../logic/powerups';
import { fireIntervalMs, getWeaponSpec, PLAYER_BULLET_SPEED } from '../logic/weapon';
import {
  canUseUlt,
  chargeByTime,
  chargeUlt,
  ULT_PER_KILL,
  ultInvincibleUntil,
} from '../logic/ultimate';
import { Hud } from '../ui/Hud';
import type { GameOverData } from './GameOverScene';

type Sprite = Phaser.Physics.Arcade.Sprite;

/** Temporary until every kind exists (removed in T06). */
const IMPLEMENTED_KINDS: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['normal', 'charger', 'defender', 'sniper']);

const PLAYER_SPEED = 300; // px/s
const PLAYER_HITBOX = 12; // smaller than the 32px texture (bullet-hell convention)
const PLAYER_START_Y = GAME_HEIGHT - 100;
const OFFSCREEN_MARGIN = 40;
const STARFIELD_SPEED = 60; // px/s
const MAX_FRAME_DELTA_MS = 50; // avoid time jumps after a hiccup / tab switch
const GAME_OVER_DELAY_MS = 700;
const POWERUP_FALL_SPEED = 110; // px/s
const PLAYER_BULLET_POOL = 600; // Lv20 fires 18 bullets per shot
const ENEMY_BULLET_POOL = 600;

const POWERUP_TEXTURES: Record<PowerupKind, string> = {
  power: TextureKeys.Powerup,
  shield: TextureKeys.PowerupShield,
  heal: TextureKeys.PowerupHeal,
};

export class GameScene extends Phaser.Scene {
  // Declared without initializers: the scene instance is reused on restart, so all state is reset in create().
  private run!: RunState;
  private player!: Sprite;
  private playerBullets!: Phaser.Physics.Arcade.Group;
  private enemies!: Phaser.Physics.Arcade.Group;
  private enemyBullets!: Phaser.Physics.Arcade.Group;
  private powerups!: Phaser.Physics.Arcade.Group;
  private hud!: Hud;
  private world!: World;
  private hazards!: HazardLayer;
  private diff!: DifficultyParams;
  private shieldRing!: Phaser.GameObjects.Arc;
  private starfield!: Phaser.GameObjects.TileSprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  };

  constructor() {
    super(SceneKeys.Game);
  }

  /** Arrow field: the same reference is passed to on() and off(). */
  private pauseGame = (): void => {
    if (!this.run || this.run.isOver || !this.scene.isActive()) return;
    this.scene.launch(SceneKeys.Pause);
    this.scene.pause();
  };

  private useUltimate = (): void => {
    if (!this.run || this.run.isOver || !canUseUlt(this.run.ultGauge)) return;
    const now = this.run.elapsedMs;
    this.run.ultGauge = 0;
    for (const enemy of this.enemies.getChildren() as Sprite[]) {
      if (!enemy.active) continue;
      // on-screen enemies only (ones still waiting above the screen survive)
      if (enemy.x < -20 || enemy.x > GAME_WIDTH + 20 || enemy.y < -20 || enemy.y > GAME_HEIGHT + 20) continue;
      this.killEnemy(enemy, { chargeUlt: false });
    }
    // T07: boss takes ULT_BOSS_DAMAGE_RATIO of max HP here
    this.run.health = { ...this.run.health, invincibleUntilMs: ultInvincibleUntil(this.run.health.invincibleUntilMs, now) };
    this.cameras.main.flash(300, 255, 255, 255);
    this.hud.flash('ULTIMATE!');
  };

  private resetKeysOnResume = (): void => {
    // keys released while paused would otherwise stay "down" and move the player by itself
    this.input.keyboard?.resetKeys();
  };

  create(): void {
    this.run = createRunState();
    // a previous run ends with physics.pause(); make sure the world runs again
    this.physics.resume();

    this.starfield = this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, TextureKeys.Starfield).setOrigin(0, 0);

    this.playerBullets = this.physics.add.group({ defaultKey: TextureKeys.PlayerBullet, maxSize: PLAYER_BULLET_POOL });
    this.enemies = this.physics.add.group({ defaultKey: TextureKeys.Enemy, maxSize: 60 });
    this.enemyBullets = this.physics.add.group({ defaultKey: TextureKeys.EnemyBullet, maxSize: ENEMY_BULLET_POOL });
    this.powerups = this.physics.add.group({ defaultKey: TextureKeys.Powerup, maxSize: 20 });

    this.player = this.physics.add.sprite(GAME_WIDTH / 2, PLAYER_START_Y, TextureKeys.Player);
    this.player.setCollideWorldBounds(true).setDepth(10);
    (this.player.body as Phaser.Physics.Arcade.Body).setSize(PLAYER_HITBOX, PLAYER_HITBOX, true);
    this.shieldRing = this.add.circle(0, 0, 20).setStrokeStyle(2, COLORS.shield, 0.9).setDepth(11).setVisible(false);

    this.diff = getDifficulty(0, { bossAlive: false });
    this.hazards = new HazardLayer(this);
    this.world = {
      scene: this,
      player: this.player,
      enemies: this.enemies,
      now: () => this.run.elapsedMs,
      difficulty: () => this.diff,
      fireEnemyBullet: (spec) => this.fireEnemyBullet(spec),
      hazards: this.hazards,
    };

    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.wasd = kb.addKeys({ up: 'W', down: 'S', left: 'A', right: 'D' }) as GameScene['wasd'];

    // Callback argument order follows the overlap() argument order.
    this.physics.add.overlap(this.playerBullets, this.enemies, this.onBulletHitEnemy, undefined, this);
    this.physics.add.overlap(this.player, this.enemies, this.onPlayerHitEnemy, undefined, this);
    this.physics.add.overlap(this.player, this.enemyBullets, this.onPlayerHitBullet, undefined, this);
    this.physics.add.overlap(this.player, this.powerups, this.onPlayerGetPowerup, undefined, this);

    this.hud = new Hud(this);
    this.hud.update(this.run);

    kb.on('keydown-ESC', this.pauseGame);
    // keyboard listeners are removed by Phaser on scene shutdown (unlike game.events below)
    kb.on('keydown-SPACE', this.useUltimate);
    // game.events outlives this scene: listeners MUST be removed on shutdown or they pile up per restart
    this.game.events.on(Phaser.Core.Events.BLUR, this.pauseGame);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.pauseGame);
    this.events.on(Phaser.Scenes.Events.RESUME, this.resetKeysOnResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, this.pauseGame);
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.pauseGame);
      this.events.off(Phaser.Scenes.Events.RESUME, this.resetKeysOnResume);
    });
  }

  update(_time: number, delta: number): void {
    if (this.run.isOver) return;

    const dt = Math.min(delta, MAX_FRAME_DELTA_MS);
    this.run.elapsedMs += dt;
    const now = this.run.elapsedMs;
    const ctx = { bossAlive: false }; // T07 wires the real boss state
    this.diff = getDifficulty(now, ctx);
    const diff = this.diff;

    this.starfield.tilePositionY -= (STARFIELD_SPEED * dt) / 1000;
    this.run.ultGauge = chargeByTime(this.run.ultGauge, dt);

    this.updateMovement();

    // Auto fire. No catch-up loop: after a frame drop we fire once, not a burst.
    if (now >= this.run.nextFireAtMs) {
      this.fireWeapon();
      this.run.nextFireAtMs = now + fireIntervalMs(this.run.powerLevel, now < this.run.rapidFireUntilMs);
    }

    this.run.spawnAccumulatorMs += dt;
    if (this.run.spawnAccumulatorMs >= diff.spawnIntervalMs) {
      this.run.spawnAccumulatorMs -= diff.spawnIntervalMs;
      this.spawnByKind(now, ctx);
    }

    for (const enemy of this.enemies.getChildren() as Sprite[]) {
      if (enemy.active) updateEnemy(this.world, enemy, dt);
    }
    this.hazards.update(now, this.player, PLAYER_HITBOX / 2, () => this.damagePlayer());

    this.recycleOffscreen(this.playerBullets);
    this.recycleOffscreen(this.enemies);
    this.recycleOffscreen(this.enemyBullets);
    this.recycleOffscreen(this.powerups);

    this.player.setAlpha(isInvincible(this.run.health, now) ? (Math.floor(now / 100) % 2 ? 0.3 : 1) : 1);
    this.shieldRing.setPosition(this.player.x, this.player.y).setVisible(this.run.health.shield);
    this.hud.update(this.run);
  }

  private updateMovement(): void {
    const right = this.cursors.right.isDown || this.wasd.right.isDown;
    const left = this.cursors.left.isDown || this.wasd.left.isDown;
    const down = this.cursors.down.isDown || this.wasd.down.isDown;
    const up = this.cursors.up.isDown || this.wasd.up.isDown;

    let x = (right ? 1 : 0) - (left ? 1 : 0);
    let y = (down ? 1 : 0) - (up ? 1 : 0);
    if (x !== 0 && y !== 0) {
      x /= Math.SQRT2;
      y /= Math.SQRT2;
    }
    this.player.setVelocity(x * PLAYER_SPEED, y * PLAYER_SPEED);
  }

  private fireWeapon(): void {
    const spec = getWeaponSpec(this.run.powerLevel);
    for (const shot of spec.shots) {
      const bullet = this.playerBullets.get() as Sprite | null;
      if (!bullet) return;
      bullet.enableBody(true, this.player.x + shot.offsetX, this.player.y - 18, true, true);
      bullet.setRotation(Phaser.Math.DegToRad(shot.angleDeg));
      const v = this.physics.velocityFromAngle(-90 + shot.angleDeg, PLAYER_BULLET_SPEED);
      bullet.setVelocity(v.x, v.y);
    }
  }

  private spawnByKind(now: number, ctx: { bossAlive: boolean }): void {
    const available = unlockedKinds(now, ctx).filter((k) => IMPLEMENTED_KINDS.has(k));
    const kind = available.length ? pickKind(kindWeights(this.diff.pressure, available), Math.random()) : 'normal';
    spawnShip(this.world, kind as SpawnableShip);
  }

  private fireEnemyBullet(spec: EnemyBulletSpec): Sprite | null {
    const bullet = this.enemyBullets.get() as Sprite | null;
    if (!bullet) return null;
    bullet.enableBody(true, spec.x, spec.y, true, true);
    const large = spec.size === 'large';
    bullet.setTexture(large ? TextureKeys.EnemyBulletLarge : TextureKeys.EnemyBullet);
    const body = bullet.body as Phaser.Physics.Arcade.Body;
    if (large) body.setCircle(8, 2, 2);
    else body.setCircle(4, 1, 1);
    const v = this.physics.velocityFromRotation(spec.angleRad, spec.speed);
    bullet.setVelocity(v.x, v.y);
    return bullet;
  }

  private recycleOffscreen(group: Phaser.Physics.Arcade.Group): void {
    const m = OFFSCREEN_MARGIN;
    for (const obj of group.getChildren() as Sprite[]) {
      if (!obj.active) continue;
      // enemies spawn at y=-30, so allow extra room above the screen
      if (obj.x < -m || obj.x > GAME_WIDTH + m || obj.y < -m - 40 || obj.y > GAME_HEIGHT + m) {
        obj.disableBody(true, true);
      }
    }
  }

  private onBulletHitEnemy(bulletObj: unknown, enemyObj: unknown): void {
    const bullet = bulletObj as Sprite;
    const enemy = enemyObj as Sprite;
    // One bullet can overlap two enemies in the same frame: ignore already-consumed objects.
    if (!bullet.active || !enemy.active) return;

    bullet.disableBody(true, true);
    if (onEnemyBulletHit(this.world, enemy)) this.killEnemy(enemy);
  }

  private killEnemy(enemy: Sprite, opts: { chargeUlt?: boolean } = {}): void {
    const { x, y } = enemy; // read before disabling
    this.run.kills += 1;
    // ultimate kills do not refill the gauge (prevents chaining ultimates)
    if (opts.chargeUlt !== false) this.run.ultGauge = chargeUlt(this.run.ultGauge, ULT_PER_KILL);
    enemy.disableBody(true, true);
    if (shouldDropPowerup(Math.random())) this.dropPowerup(x, y);
  }

  private dropPowerup(x: number, y: number): void {
    const powerup = this.powerups.get() as Sprite | null;
    if (!powerup) return;
    const kind = pickPowerupKind(Math.random());
    powerup.enableBody(true, x, y, true, true);
    // pooled sprites keep their previous texture/data: always reset both
    powerup.setTexture(POWERUP_TEXTURES[kind]);
    powerup.setData('kind', kind);
    powerup.setVelocity(0, POWERUP_FALL_SPEED);
    powerup.setAngularVelocity(90);
  }

  private onPlayerGetPowerup(_playerObj: unknown, powerupObj: unknown): void {
    const powerup = powerupObj as Sprite;
    if (!powerup.active) return;
    powerup.disableBody(true, true);
    const result = applyPowerup(
      { powerLevel: this.run.powerLevel, rapidFireUntilMs: this.run.rapidFireUntilMs, health: this.run.health },
      powerup.getData('kind') as PowerupKind,
      this.run.elapsedMs,
    );
    this.run.powerLevel = result.powerLevel;
    this.run.rapidFireUntilMs = result.rapidFireUntilMs;
    this.run.health = result.health;
    this.hud.flash(result.message);
  }

  private onPlayerHitEnemy(_playerObj: unknown, enemyObj: unknown): void {
    const enemy = enemyObj as Sprite;
    if (!enemy.active) return;
    // ramming does not count as a kill
    enemy.disableBody(true, true);
    this.damagePlayer();
  }

  private onPlayerHitBullet(_playerObj: unknown, bulletObj: unknown): void {
    const bullet = bulletObj as Sprite;
    if (!bullet.active) return;
    bullet.disableBody(true, true);
    this.damagePlayer();
  }

  private damagePlayer(): void {
    if (this.run.isOver) return;
    const result = applyHit(this.run.health, this.run.elapsedMs);
    this.run.health = result.state;
    if (result.damaged) this.cameras.main.shake(120, 0.008);
    if (result.shieldBroken) {
      this.hud.flash('SHIELD BREAK');
      this.cameras.main.flash(120, 79, 195, 247);
    }
    if (result.dead) this.endRun();
  }

  private endRun(): void {
    this.run.isOver = true;
    this.physics.pause();
    this.player.setTint(0xff0000).setAlpha(1);

    const data: GameOverData = {
      kills: this.run.kills,
      // the server rejects non-integers
      survivalMs: Math.floor(this.run.elapsedMs),
    };
    this.time.delayedCall(GAME_OVER_DELAY_MS, () => this.scene.start(SceneKeys.GameOver, data));
  }
}
