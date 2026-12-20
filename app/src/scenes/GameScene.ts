import Phaser from 'phaser';
import { ENEMY_ART_SCALE, ENEMY_SPRITE_SCALE, PLAYER_ART_SCALE, PLAYER_SPRITE_SCALE, RENDER_SCALE } from '../logic/artScale';
import { useHdCamera } from './hdCamera';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { AnimKeys, SceneKeys, TextureKeys } from '../config/keys';
import { polygonHitsWave } from '../logic/droneWave';
import { DRAGON_HITBOX_BOUNDS, hitboxAt, polygonHitsBeam, polygonHitsCircle, polygonHitsRect, polygonsOverlap, type Vec } from '../logic/playerHitbox';
import { pointInBossShape } from '../logic/bossArt';
import { DRAGON_PIECES, DRIP, FACE, gridPieces, pieceLaunch, SHATTER, SPRAY, sprayAngle } from '../logic/bossGore';
import { isCrescentLook } from '../config/crescent';
import { SKIN_PALETTES, type SkinPalette } from '../config/skins';
import { equippedLook, loadSkins, type DragonStage, type SkinId } from '../logic/skins';
import { finishSkinSwap, queueSkinSwap } from './skinTextures';
import {
  advanceCycleClock,
  createCycleClock,
  cycleTimeOf,
  DifficultyParams,
  getDifficulty,
  kindWeights,
  pickKind,
  restartCycleAfterBoss,
  unlockedKinds,
  type CycleClock,
  type CycleTime,
  type EnemyKind,
} from '../logic/difficulty';
import { BOSS_NAMES, BOSS_SCORE, bossKillScore, bossKindForCycle, shouldSpawnBoss, type BossDamageResult } from '../logic/boss';
import { Boss } from '../entities/boss';
import { crushScale, WAXBALL, waxballScale, waxScale } from '../logic/waxball';
import { BOSS_BAR, BossBar } from '../ui/BossBar';
import { onEnemyBulletHit, spawnShip, updateEnemy } from '../entities/enemies';
import { spawnMines } from '../entities/mines';
import { HazardLayer } from '../entities/hazards';
import { type EnemyBulletSpec, getEnemyState, type World } from '../entities/world';
import { type WaxShotData, WaxShots } from '../entities/waxShots';
import { DEFENDER, defenderChargeProgress, isInvulnerableKind, type ShipKind } from '../logic/enemyStats';
import { SNIPER, sniperCapApplies } from '../logic/sniper';
import { applyHit, isInvincible } from '../logic/playerHealth';
import { createRunState, RunState } from '../logic/runState';
import { applyPowerup, BONUS_DROP, nextBonusDelayMs, pickPowerupKind, PowerupKind, shouldDropPowerup, shouldForceUltDrop } from '../logic/powerups';
import { type BulletLook, CRESCENT_SPACING_PX, fireIntervalMs, getWeaponSpec, LEAF_OFFSETS_PX, MAX_POWER_LEVEL } from '../logic/weapon';
import { EVOLUTION_FLASH, evolutionBanner, isUltFinal, moveSpeedMultiplier, reachedEvolution, ULT_FINAL_BOSS_RATIO, ultChargeMultiplier, ultClearsBullets } from '../logic/evolution';
import { loadInventory, takeItem } from '../logic/shop';
import { allowPowerDrop, powerLevelCap } from '../logic/levelCap';
import { DASH, DASH_SPEED, DASH_SPEED_X, isDashing, tryStartDash } from '../logic/dash';
import { COIN, coinMagnetVelocity, coinsForKill } from '../logic/coins';
import { loadUltIntroSeen, markUltIntroSeen, ULT_INTRO_TEXT } from '../logic/ultIntro';
import { METEOR, meteorsActive, meteorX, nextMeteorDelayMs } from '../logic/meteor';
import { festivalCoinsDue, festivalOver, GOLD_FESTIVAL, isFinalBossKill } from '../logic/finale';
import { HIT_SPARK, MUZZLE_FLASH, muzzleFlashFrame, muzzleFlashWidthPx, ULT_WAVE, ultWaveRings, BOSS_INTRO, bossIntroFrame, ULT_FLAME, ultFlameFrame } from '../logic/effects';
import {
  pickUltSource,
  chargeByTime,
  chargeUlt,
  ULT_BOSS_DAMAGE_RATIO,
  ULT_PER_BOSS_HIT,
  ULT_PER_KILL,
  ultInvincibleUntil,
} from '../logic/ultimate';
import { Hud } from '../ui/Hud';
import type { GameOverData } from './GameOverScene';
import type { LoadoutChoice } from './LoadoutScene';

type Sprite = Phaser.Physics.Arcade.Sprite;

/** px/s; horizontal is 1.5x the old 480px field's 300 so crossing the 720px field takes as long */
const PLAYER_SPEED_X = 450;
const PLAYER_SPEED_Y = 300;
const PLAYER_START_Y = GAME_HEIGHT - 100;
const OFFSCREEN_MARGIN = 40;
const STARFIELD_SPEED = 60; // px/s
const MAX_FRAME_DELTA_MS = 50; // avoid time jumps after a hiccup / tab switch
const GAME_OVER_DELAY_MS = 700;
const POWERUP_FALL_SPEED = 110; // px/s
const DASH_GHOST_INTERVAL_MS = 33; // ~4 afterimages per 0.1s dash
const PLAYER_BULLET_POOL = 300; // Lv25+: 5 lines + 2 wings, rapid fire included
const ENEMY_BULLET_POOL = 600;

const POWERUP_TEXTURES: Record<PowerupKind, string> = {
  power: TextureKeys.Powerup,
  shield: TextureKeys.PowerupShield,
  heal: TextureKeys.PowerupHeal,
  ult: TextureKeys.PowerupUlt,
};

const BULLET_TEXTURES: Record<BulletLook, string> = {
  bolt4: TextureKeys.PlayerBullet,
  bolt5: TextureKeys.PlayerBolt5,
  bolt6: TextureKeys.PlayerBolt6,
  bolt7: TextureKeys.PlayerBolt7,
  leaf: TextureKeys.Leaf,
  crescent: TextureKeys.Crescent,
  crescentAmber: TextureKeys.CrescentAmber,
  crescentOrange: TextureKeys.CrescentOrange,
  crescentEmber: TextureKeys.CrescentEmber,
  crescentBlaze: TextureKeys.CrescentBlaze,
  crescentInferno: TextureKeys.CrescentInferno,
  dragon17: TextureKeys.DragonBreath17,
  dragon18: TextureKeys.DragonBreath18,
  dragon19: TextureKeys.DragonBreath19,
  dragon20: TextureKeys.DragonBreath20,
  dragon21: TextureKeys.DragonBreath21,
  wingL: TextureKeys.WingL,
  wingR: TextureKeys.WingR,
};

/** hitbox in texture px (HD textures: 2x the old 1x numbers; x sprite scale 0.7 = old x1.4 in the world) */
// breath lines: 32 of the 40px-wide texture, so the touching lines leave ~6px gaps
const BULLET_BODIES: Partial<Record<BulletLook, { w: number; h: number; center?: boolean }>> = {
  bolt4: { w: 8, h: 28 },
  bolt5: { w: 10, h: 28 },
  bolt6: { w: 12, h: 28 },
  bolt7: { w: 14, h: 28 },
  leaf: { w: 24, h: 32 },
  crescent: { w: 32, h: 24 },
  crescentAmber: { w: 32, h: 24 },
  crescentOrange: { w: 32, h: 24 },
  crescentEmber: { w: 32, h: 24 },
  crescentBlaze: { w: 32, h: 24 },
  crescentInferno: { w: 32, h: 24 },
  dragon17: { w: 40, h: 24 },
  dragon18: { w: 34, h: 24 },
  dragon19: { w: 34, h: 24 },
  dragon20: { w: 36, h: 24 },
  dragon21: { w: 36, h: 24 },
  // wings: most of the wing counts (centered), not just the front like the breath lines
  wingL: { w: 76, h: 90, center: true },
  wingR: { w: 76, h: 90, center: true },
};

/** Stored on each player bullet via setData('shot', ...). */
interface ShotData {
  damage: number;
  pierce: boolean;
  /** spawnIds already hit by this piercing bullet */
  hitIds: Set<number> | null;
  hitBoss: boolean;
  /** hit-spark tint: the bullet's color */
  color: number;
  /** one id per volley (all bullets of one trigger share it): defenders count a volley once */
  volleyId: number;
}

/** one particle emitter per spark color (bolts, leaves, each breath level) */

export class GameScene extends Phaser.Scene {
  // Declared without initializers: the scene instance is reused on restart, so all state is reset in create().
  private run!: RunState;
  private player!: Sprite;
  private playerBullets!: Phaser.Physics.Arcade.Group;
  private enemies!: Phaser.Physics.Arcade.Group;
  private enemyBullets!: Phaser.Physics.Arcade.Group;
  private powerups!: Phaser.Physics.Arcade.Group;
  private coins!: Phaser.Physics.Arcade.Group;
  private hud!: Hud;
  private world!: World;
  private hazards!: HazardLayer;
  private waxShots!: WaxShots;
  // reset in create(): the scene instance is reused, so a stale boss would leak into the next run
  private boss!: Boss | null;
  private bossBar!: BossBar;
  private bossColliders!: Phaser.Physics.Arcade.Collider[];
  private cycleClock!: CycleClock;
  private prevCycleTime!: CycleTime;
  private diff!: DifficultyParams;
  private shieldRing!: Phaser.GameObjects.Arc;
  /** P level caps on (e2e turns them off in lib.start for deterministic pickups) */
  private powerCapOn!: boolean;
  /** guaranteed ULT item before the 2nd boss (e2e turns it off for deterministic checks) */
  private ultGuaranteeOn!: boolean;
  /** e2e switch: meteors after the 2nd boss */
  private meteorOn!: boolean;
  private nextMeteorAtMs!: number;
  /** warned columns: the fireball drops at atMs */
  private pendingMeteors!: { x: number; atMs: number }[];
  /** e2e switch: the final boss kill starts the festival and ends the run */
  private finaleOn!: boolean;
  /** game time the gold festival started (null = not running) */
  private festivalStartMs!: number | null;
  private festivalSpawned!: number;
  /** the Lv22 ult intro was closed on this browser (localStorage); e2e sets it in lib.start() */
  private ultIntroSeen!: boolean;
  /** true while the one-time Lv22 intro is shown (world frozen like the boss intro) */
  private ultIntroOpen!: boolean;
  private ultIntroLayer!: Phaser.GameObjects.Container;
  private volleyCounter!: number;
  /** defender charge orbs, redrawn each frame */
  private defenderCharge!: Phaser.GameObjects.Graphics;
  /** reused for every Lv9+ shot; driven by game time in updateMuzzleFlash */
  private muzzleFlash!: Phaser.GameObjects.Image;
  private muzzleFlashAtMs!: number;
  /** ultimate shockwave rings, redrawn each frame from game time */
  private ultWave!: Phaser.GameObjects.Graphics;
  private ultWaveAtMs!: number;
  private ultWaveX!: number;
  private ultWaveY!: number;
  /** last ultimate was the Lv24 ult-evolution version (golden 5-ring wave) */
  private ultWaveFinal!: boolean;
  /** ultimate dragon flame, driven by the same clock as the shockwave */
  private ultFlame!: Phaser.GameObjects.Image;
  /** boss intro length; e2e sets 0 in lib.start() to keep boss timings deterministic */
  private bossIntroMs!: number;
  /** > 0 while the intro freeze is running */
  private bossIntroLeftMs!: number;
  private bossIntroSinceMs!: number;
  private bossIntroLayer!: Phaser.GameObjects.Container;
  private bossIntroOverlay!: Phaser.GameObjects.Rectangle;
  private bossIntroStripes!: [Phaser.GameObjects.Rectangle, Phaser.GameObjects.Rectangle];
  private bossIntroTitle!: Phaser.GameObjects.Text;
  private bossIntroName!: Phaser.GameObjects.Text;
  /** the dragon skin of this run (e2e reads it) */
  skin!: SkinId;
  /** the chosen stage of this run's dragon (e2e reads it) */
  stage!: DragonStage;
  private palette!: SkinPalette;
  private sparkEmitters!: Map<number, Phaser.GameObjects.Particles.ParticleEmitter>;
  private blood!: Phaser.GameObjects.Particles.ParticleEmitter;
  private bloodBurst!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** round drops falling from the chin under 25% hp */
  private bloodDrip!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** waxball hits: tiny wax chips, gone fast (no blood) */
  private waxChips!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** waxball stage up / pop: a round burst of wax chips */
  private waxBurst!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** the face spurts at most every SPRAY.faceEveryMs */
  private nextFaceSprayAtMs = 0;
  private nextBloodDripAtMs = 0;
  private nextGhostAtMs!: number;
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

  preload(): void {
    queueSkinSwap(this, equippedLook(loadSkins()));
  }

  /** Arrow field: the same reference is passed to on() and off(). */
  private pauseGame = (): void => {
    if (!this.run || this.run.isOver || !this.scene.isActive()) return;
    this.scene.launch(SceneKeys.Pause);
    this.scene.pause();
  };

  /** Exact player hitbox (trapezoid) in world space. */
  private playerHitbox(): Vec[] {
    return hitboxAt(this.player.x, this.player.y);
  }

  /** Overlap process callbacks: the arcade body is only the trapezoid's bounding box. */
  private playerHitsRect = (_p: unknown, o: unknown): boolean => {
    const b = (o as Sprite).body as Phaser.Physics.Arcade.Body;
    return polygonHitsRect(this.playerHitbox(), b.x, b.y, b.width, b.height);
  };

  private playerHitsCircle = (_p: unknown, o: unknown): boolean => {
    const b = (o as Sprite).body as Phaser.Physics.Arcade.Body;
    return polygonHitsCircle(this.playerHitbox(), b.center.x, b.center.y, b.halfWidth);
  };

  /** waves are wide bands (box), the rest round */
  private playerHitsWax = (_p: unknown, o: unknown): boolean =>
    ((o as Sprite).getData('wax') as WaxShotData | undefined)?.kind === 'wave' ? this.playerHitsRect(_p, o) : this.playerHitsCircle(_p, o);

  /** boss overlaps: the arcade body is only the box around the dragon's hit shape */
  private bulletHitsBoss = (_b: unknown, bullet: unknown): boolean => {
    const shape = this.boss?.hitShape();
    if (!shape) return true; // drawn boss: the body box
    const s = bullet as Sprite;
    return pointInBossShape(shape, s.x, s.y);
  };

  private playerHitsBoss = (_p: unknown, o: unknown): boolean => {
    const shape = this.boss?.hitShape();
    if (!shape) return this.boss?.kind === 'W' ? this.playerHitsCircle(_p, o) : this.playerHitsRect(_p, o); // the waxball body is a circle
    const poly = this.playerHitbox();
    return polygonHitsCircle(poly, shape.circle.x, shape.circle.y, shape.circle.r) || polygonsOverlap(poly, shape.triangle);
  };

  private useUltimate = (): void => {
    if (!this.run || this.run.isOver || this.bossIntroLeftMs > 0 || this.ultIntroOpen) return;
    const source = pickUltSource(this.run.ultGauge, this.run.ultCharges);
    if (!source) return;
    const now = this.run.elapsedMs;
    // a full gauge is spent first; a stored charge leaves the gauge untouched (it keeps filling)
    if (source === 'gauge') this.run.ultGauge = 0;
    else this.run.ultCharges -= 1;
    this.run.counters.ults += 1;
    for (const enemy of this.enemies.getChildren() as Sprite[]) {
      if (!enemy.active || isInvulnerableKind(getEnemyState(enemy).kind)) continue;
      // on-screen enemies only (ones still waiting above the screen survive)
      if (enemy.x < -20 || enemy.x > GAME_WIDTH + 20 || enemy.y < -20 || enemy.y > GAME_HEIGHT + 20) continue;
      this.killEnemy(enemy, { chargeUlt: false });
    }
    const lv = this.run.powerLevel;
    const final = isUltFinal(lv);
    if (ultClearsBullets(lv)) {
      for (const b of this.enemyBullets.getChildren() as Sprite[]) if (b.active) b.disableBody(true, true);
      this.waxShots.clear();
    }
    if (this.boss && !this.boss.isEntering(now)) {
      this.damageBoss(this.boss.health.maxHp * (final ? ULT_FINAL_BOSS_RATIO : ULT_BOSS_DAMAGE_RATIO), now, true);
    }
    this.run.health = { ...this.run.health, invincibleUntilMs: ultInvincibleUntil(this.run.health.invincibleUntilMs, now) };
    this.ultWaveAtMs = now;
    this.ultWaveX = this.player.x;
    this.ultWaveY = this.player.y;
    this.ultWaveFinal = final;
    if (final) this.cameras.main.flash(250, 255, 215, 64);
    else this.cameras.main.flash(150, 255, 255, 255);
    this.cameras.main.shake(200, 0.004);
    this.hud.flash('ULTIMATE!');
  };

  /** Q: turn a shop shield into an active shield; kept when a shield is already on. */
  private useShopShield = (): void => {
    if (!this.run || this.run.isOver || this.bossIntroLeftMs > 0 || this.ultIntroOpen) return;
    if (this.run.shopShield <= 0 || this.run.health.shield) return; // already shielded: keep the item
    this.run.shopShield -= 1;
    takeItem('shield');
    this.run.counters.items += 1;
    this.run.health = { ...this.run.health, shield: true };
    this.hud.flash('SHIELD!');
  };

  private useDash = (): void => {
    if (!this.run || this.run.isOver || this.bossIntroLeftMs > 0 || this.ultIntroOpen) return;
    const now = this.run.elapsedMs;
    const a = this.readAxes();
    const next = tryStartDash(this.run.dash, a.x, a.y, now);
    if (next === this.run.dash) return; // not ready or no direction
    this.run.dash = next;
    this.run.counters.dashes += 1;
    this.run.health = { ...this.run.health, invincibleUntilMs: Math.max(this.run.health.invincibleUntilMs, now + DASH.invincibleMs) };
    this.nextGhostAtMs = 0; // first afterimage on the next movement update
  };

  private resetKeysOnResume = (): void => {
    // keys released while paused would otherwise stay "down" and move the player by itself
    this.input.keyboard?.resetKeys();
  };

  create(data?: Partial<LoadoutChoice>): void {
    useHdCamera(this);
    // the equipped dragon skin: textures swapped under the same keys (or kept when a file failed), effect colors follow it
    const look = finishSkinSwap(this, equippedLook(loadSkins()));
    this.skin = look.skin;
    this.stage = look.stage;
    this.palette = SKIN_PALETTES[this.skin];
    this.physics.world.setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT); // world stays 720x768 (the canvas is 2x)
    this.run = createRunState();
    // held items chosen in the loadout window (none when started another way): the ultimate is spent now, the shield waits for Q
    const choice = { shield: data?.shield === true, ult: data?.ult === true };
    if (choice.ult && takeItem('ult')) {
      this.run.ultCharges += 1;
      this.run.counters.items += 1;
    }
    this.run.shopShield = choice.shield && loadInventory().shield > 0 ? 1 : 0;
    this.powerCapOn = true;
    this.ultGuaranteeOn = true;
    this.finaleOn = true;
    this.meteorOn = true;
    this.nextMeteorAtMs = 0;
    this.pendingMeteors = [];
    this.festivalStartMs = null;
    this.festivalSpawned = 0;
    this.volleyCounter = 0;
    this.run.nextBonusAtMs = nextBonusDelayMs(Math.random(), false);
    this.boss = null;
    this.bossColliders = [];
    this.cycleClock = createCycleClock();
    this.prevCycleTime = { cycle: 0, inCycleMs: 0 };
    // a previous run ends with physics.pause(); make sure the world runs again
    this.physics.resume();

    this.starfield = this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, TextureKeys.Starfield).setOrigin(0, 0);

    this.playerBullets = this.physics.add.group({ defaultKey: TextureKeys.PlayerBullet, maxSize: PLAYER_BULLET_POOL });
    this.enemies = this.physics.add.group({ defaultKey: TextureKeys.Enemy, maxSize: 60 });
    this.enemyBullets = this.physics.add.group({ defaultKey: TextureKeys.EnemyBullet, maxSize: ENEMY_BULLET_POOL });
    this.powerups = this.physics.add.group({ defaultKey: TextureKeys.Powerup, maxSize: 20 });
    this.coins = this.physics.add.group({ defaultKey: TextureKeys.Coin, maxSize: 160 });

    this.player = this.physics.add.sprite(GAME_WIDTH / 2, PLAYER_START_Y, TextureKeys.Player);
    this.player.setCollideWorldBounds(true).setDepth(10).setScale(PLAYER_SPRITE_SCALE);
    this.player.play(AnimKeys.DragonFly);
    const pb = this.player.body as Phaser.Physics.Arcade.Body;
    // body = hitbox bounds (pickups, world bounds); exact collisions use the trapezoid in the process callbacks
    // arcade bodies are in texture px (x sprite scale): divide the world-size bounds by the scale
    const s = PLAYER_SPRITE_SCALE;
    pb.setSize(DRAGON_HITBOX_BOUNDS.width / s, DRAGON_HITBOX_BOUNDS.height / s, false);
    pb.setOffset(this.player.width / 2 + DRAGON_HITBOX_BOUNDS.left / s, this.player.height / 2 + DRAGON_HITBOX_BOUNDS.top / s);
    this.muzzleFlash = this.add.image(0, 0, TextureKeys.MuzzleFlash).setBlendMode(Phaser.BlendModes.ADD).setDepth(11).setVisible(false);
    this.muzzleFlashAtMs = -Infinity;
    this.defenderCharge = this.add.graphics().setDepth(9);
    this.ultWave = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setDepth(ULT_WAVE.depth).setVisible(false);
    this.ultWaveAtMs = -Infinity;
    this.ultWaveX = 0;
    this.ultWaveY = 0;
    this.ultWaveFinal = false;
    this.ultFlame = this.add.image(0, 0, TextureKeys.UltFlame).setBlendMode(Phaser.BlendModes.ADD).setDepth(ULT_FLAME.depth).setVisible(false);
    // display objects die on shutdown, so emitters are rebuilt on every create()
    this.sparkEmitters = new Map();
    for (const color of new Set([this.palette.playerBullet, this.palette.leaf, ...Object.values(this.palette.crescent)])) {
      const emitter = this.add
        .particles(0, 0, TextureKeys.Spark, {
          speed: { min: HIT_SPARK.speedMin, max: HIT_SPARK.speedMax },
          angle: { min: HIT_SPARK.angleMin, max: HIT_SPARK.angleMax },
          lifespan: { min: HIT_SPARK.lifespanMinMs, max: HIT_SPARK.lifespanMaxMs },
          scale: { start: 1, end: 0 },
          alpha: { start: HIT_SPARK.startAlpha, end: 0 },
          tint: color,
          blendMode: Phaser.BlendModes.ADD,
          emitting: false,
          maxAliveParticles: HIT_SPARK.maxAlive,
        })
        .setDepth(HIT_SPARK.depth);
      this.sparkEmitters.set(color, emitter);
    }
    // boss blood (normal blend: ADD would turn the red neon). Streaks turn to their flight direction.
    const streakScale = 1 / RENDER_SCALE;
    const turn = (p: Phaser.GameObjects.Particles.Particle | undefined): number => (p ? sprayAngle(p.velocityX, p.velocityY) : 0);
    const sprayConfig = (min: number, max: number, speedMax: number, maxAlive: number): Phaser.Types.GameObjects.Particles.ParticleEmitterConfig => ({
      speed: { min: SPRAY.speedMin, max: speedMax },
      angle: { min, max },
      gravityY: SPRAY.gravityY,
      lifespan: { min: SPRAY.lifespanMinMs, max: SPRAY.lifespanMaxMs },
      scale: { start: SPRAY.scaleStart * streakScale, end: SPRAY.scaleEnd * streakScale },
      alpha: { start: 1, end: 0.2 },
      rotate: { onEmit: (p) => turn(p), onUpdate: (p) => turn(p) },
      emitting: false,
      maxAliveParticles: maxAlive,
    });
    this.blood = this.add.particles(0, 0, TextureKeys.BloodStreak, sprayConfig(SPRAY.angleMin, SPRAY.angleMax, SPRAY.speedMax, SPRAY.maxAlive)).setDepth(SPRAY.depth);
    this.bloodBurst = this.add.particles(0, 0, TextureKeys.BloodStreak, sprayConfig(0, 360, SPRAY.burstSpeedMax, SPRAY.burstMaxAlive)).setDepth(SPRAY.depth);
    this.bloodDrip = this.add
      .particles(0, 0, TextureKeys.BloodDrop, {
        speed: { min: DRIP.speedMin, max: DRIP.speedMax },
        angle: { min: DRIP.angleMin, max: DRIP.angleMax },
        gravityY: DRIP.gravityY,
        lifespan: { min: DRIP.lifespanMinMs, max: DRIP.lifespanMaxMs },
        scale: { start: ENEMY_SPRITE_SCALE * 1.2, end: ENEMY_SPRITE_SCALE * 0.6 },
        alpha: { start: 1, end: 0.25 },
        emitting: false,
        maxAliveParticles: 40,
      })
      .setDepth(SPRAY.depth);
    const C = WAXBALL.chips;
    const chipTint = [...WAXBALL.colors];
    // wax chips: tiny and gone fast, no gravity (they must not look like the boss's shots)
    this.waxChips = this.add
      .particles(0, 0, TextureKeys.WaxChip, {
        speed: { min: C.speedMin, max: C.speedMax }, angle: { min: 0, max: 360 },
        lifespan: { min: C.lifeMinMs, max: C.lifeMaxMs },
        scale: { start: ENEMY_SPRITE_SCALE * 1.2, end: ENEMY_SPRITE_SCALE * 0.4 }, alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 }, tint: chipTint, emitting: false, maxAliveParticles: 120,
      })
      .setDepth(SPRAY.depth);
    this.waxBurst = this.add
      .particles(0, 0, TextureKeys.WaxChip, {
        speed: { min: 120, max: C.burstSpeedMax }, angle: { min: 0, max: 360 }, lifespan: C.burstLifeMs, gravityY: C.burstGravityY,
        scale: { start: ENEMY_SPRITE_SCALE * 1.6, end: ENEMY_SPRITE_SCALE * 0.4 }, alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 }, tint: chipTint, emitting: false, maxAliveParticles: 260,
      })
      .setDepth(SPRAY.depth);
    this.nextFaceSprayAtMs = 0;
    this.nextBloodDripAtMs = 0;
    this.nextGhostAtMs = 0;
    this.shieldRing = this.add.circle(0, 0, 20).setStrokeStyle(2, COLORS.shield, 0.9).setDepth(11).setVisible(false);

    this.diff = getDifficulty(this.prevCycleTime, { bossAlive: false });
    this.hazards = new HazardLayer(this);
    this.waxShots = new WaxShots(this);
    this.world = {
      scene: this,
      player: this.player,
      enemies: this.enemies,
      now: () => this.run.elapsedMs,
      difficulty: () => this.diff,
      fireEnemyBullet: (spec) => this.fireEnemyBullet(spec),
      hazards: this.hazards,
      wax: this.waxShots,
      bossesDefeated: () => this.run.bossesDefeated,
      bossAlive: () => this.boss !== null,
      sinceBossKillMs: () => this.run.elapsedMs - this.run.lastBossKillAtMs,
    };

    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.wasd = kb.addKeys({ up: 'W', down: 'S', left: 'A', right: 'D' }) as GameScene['wasd'];

    // Callback argument order follows the overlap() argument order.
    // snipers are immune: the process callback lets bullets pass straight through them
    this.physics.add.overlap(
      this.playerBullets,
      this.enemies,
      this.onBulletHitEnemy,
      (_b, e) => !isInvulnerableKind(getEnemyState(e as Sprite).kind),
      this,
    );
    this.physics.add.overlap(this.player, this.enemies, this.onPlayerHitEnemy, this.playerHitsCircle, this); // UFO bodies are circles
    this.physics.add.overlap(this.player, this.enemyBullets, this.onPlayerHitBullet, this.playerHitsCircle, this);
    this.physics.add.overlap(this.player, this.waxShots.group, this.onPlayerHitWax, this.playerHitsWax, this);
    this.physics.add.overlap(this.player, this.powerups, this.onPlayerGetPowerup, undefined, this);
    this.physics.add.overlap(this.player, this.coins, this.onPlayerGetCoin, undefined, this);

    this.bossIntroMs = BOSS_INTRO.durationMs;
    this.bossIntroLeftMs = 0;
    this.bossIntroSinceMs = 0;
    this.bossIntroOverlay = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 1).setOrigin(0, 0);
    this.bossIntroStripes = [
      this.add.rectangle(0, 300, GAME_WIDTH, 6, 0xff1744).setOrigin(0, 0.5),
      this.add.rectangle(0, 420, GAME_WIDTH, 6, 0xff1744).setOrigin(0, 0.5),
    ];
    this.bossIntroTitle = this.add
      .text(GAME_WIDTH / 2, 340, 'WARNING', { fontFamily: FONT_FAMILY, fontSize: '44px', color: '#ff5252', fontStyle: 'bold' })
      .setOrigin(0.5);
    this.bossIntroName = this.add
      .text(GAME_WIDTH / 2, 392, '', { fontFamily: FONT_FAMILY, fontSize: '22px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5);
    this.bossIntroLayer = this.add
      .container(0, 0, [this.bossIntroOverlay, ...this.bossIntroStripes, this.bossIntroTitle, this.bossIntroName])
      .setDepth(BOSS_INTRO.depth)
      .setVisible(false);


    this.ultIntroSeen = loadUltIntroSeen();
    this.ultIntroOpen = false;
    const ultColor = 0xb388ff;
    const ultHex = '#b388ff';
    const T = ULT_INTRO_TEXT;
    const introBox = this.add.rectangle(GAME_WIDTH / 2, 400, 460, 340, 0x1a2340, 0.95).setStrokeStyle(2, ultColor, 0.9).setInteractive({ useHandCursor: true });
    const introBtn = this.add.rectangle(GAME_WIDTH / 2, 532, 180, 38, ultColor, 1).setInteractive({ useHandCursor: true });
    introBox.on('pointerdown', () => this.closeUltIntro());
    introBtn.on('pointerdown', () => this.closeUltIntro());
    introBtn.on('pointerover', () => introBtn.setFillStyle(0xd1c4e9, 1));
    introBtn.on('pointerout', () => introBtn.setFillStyle(ultColor, 1));
    const txt = (y: number, str: string, size: number, color: string, bold = false) =>
      this.add.text(GAME_WIDTH / 2, y, str, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' }).setOrigin(0.5);
    this.ultIntroLayer = this.add
      .container(0, 0, [
        this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setOrigin(0, 0).setInteractive(), // swallow clicks behind the card
        txt(200, T.header, 32, COLORS.accent, true),
        introBox,
        this.add.image(GAME_WIDTH / 2, 268, TextureKeys.PowerupUlt).setScale(1.5 / RENDER_SCALE),
        txt(310, T.title, 22, '#ffffff', true),
        txt(338, T.lead, 13, '#90a4ae'),
        ...T.how.map((line, i) => txt(372 + i * 20, line, 13, '#cfd8dc')),
        ...T.levels.map((line, i) => txt(428 + i * 24, line, 14, i === 0 ? ultHex : '#cfd8dc', i === 0)),
        introBtn,
        txt(532, T.confirm, 16, '#0b1020', true),
        txt(598, T.hint, 13, COLORS.muted),
      ])
      .setDepth(96)
      .setVisible(false);

    this.hud = new Hud(this);
    this.bossBar = new BossBar(this);
    this.hud.update(this.run);

    kb.on('keydown-ESC', this.pauseGame);
    // keyboard listeners are removed by Phaser on scene shutdown (unlike game.events below)
    // ultimate = Space, dash = Shift (either side); OS key-repeat is ignored so holding a key acts once
    kb.on('keydown-SPACE', (event: KeyboardEvent) => {
      if (!event.repeat) this.useUltimate();
    });
    kb.on('keydown-SHIFT', (event: KeyboardEvent) => {
      if (!event.repeat) this.useDash();
    });
    // Lv22 intro: Enter closes it (Space stays the ultimate key)
    kb.on('keydown-ENTER', () => { if (this.ultIntroOpen) this.closeUltIntro(); });
    kb.on('keydown-Q', (event: KeyboardEvent) => {
      if (!event.repeat) this.useShopShield();
    });
    // game.events outlives this scene: listeners MUST be removed on shutdown or they pile up per restart
    this.game.events.on(Phaser.Core.Events.BLUR, this.pauseGame);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.pauseGame);
    this.events.on(Phaser.Scenes.Events.RESUME, this.resetKeysOnResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, this.pauseGame);
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.pauseGame);
      this.events.off(Phaser.Scenes.Events.RESUME, this.resetKeysOnResume);
      this.boss?.destroy(); // drops its POST_UPDATE listener (scene events outlive a restart)
    });
  }

  update(_time: number, delta: number): void {
    if (this.run.isOver) return;
    if (this.ultIntroOpen) return; // world frozen while the Lv22 intro is shown
    if (this.bossIntroLeftMs > 0) {
      this.updateBossIntro(Math.min(delta, MAX_FRAME_DELTA_MS));
      return; // world frozen: no game time, spawns, firing or input-driven movement
    }

    const dt = Math.min(delta, MAX_FRAME_DELTA_MS);
    this.run.elapsedMs += dt;
    const now = this.run.elapsedMs;
    this.cycleClock = advanceCycleClock(this.cycleClock, now, this.boss !== null);
    const ct = cycleTimeOf(this.cycleClock, now);
    if (this.festivalStartMs === null && shouldSpawnBoss(this.prevCycleTime, ct, this.boss !== null)) this.spawnBoss(ct.cycle);
    this.prevCycleTime = ct;
    const ctx = { bossAlive: this.boss !== null, bossesDefeated: this.run.bossesDefeated, sinceBossKillMs: now - this.run.lastBossKillAtMs };
    this.diff = getDifficulty(ct, ctx);
    const diff = this.diff;

    this.starfield.tilePositionY -= (STARFIELD_SPEED * dt) / 1000;
    this.run.ultGauge = chargeByTime(this.run.ultGauge, dt * ultChargeMultiplier(this.run.powerLevel));

    this.updateMovement();

    // Auto fire. No catch-up loop: after a frame drop we fire once, not a burst.
    if (now >= this.run.nextFireAtMs) {
      this.fireWeapon();
      this.run.nextFireAtMs = now + fireIntervalMs(this.run.powerLevel, now < this.run.rapidFireUntilMs);
    }
    this.updateMuzzleFlash();
    this.drawUltWave();

    if (this.festivalStartMs !== null) {
      if (this.updateFestival(now)) return; // CLEAR: the run just ended
    } else {
      this.run.spawnAccumulatorMs += dt;
      if (this.run.spawnAccumulatorMs >= diff.spawnIntervalMs) {
        this.run.spawnAccumulatorMs -= diff.spawnIntervalMs;
        this.spawnByKind(ct, ctx);
      }
      if (now >= this.run.nextBonusAtMs) {
        this.dropBonusPowerup();
        this.run.nextBonusAtMs = now + nextBonusDelayMs(Math.random(), this.boss !== null, diff.pressure);
      }
      if (this.ultGuaranteeOn && shouldForceUltDrop(this.run.bossesDefeated, this.boss !== null, now - this.run.lastBossKillAtMs, this.run.ultDropped)) {
        this.dropBonusPowerup('ult'); // one ULT item before the 2nd boss, guaranteed
      }
      this.updateMeteors(now);
    }

    for (const enemy of this.enemies.getChildren() as Sprite[]) {
      if (enemy.active) updateEnemy(this.world, enemy, dt);
    }
    this.drawDefenderCharges();
    if (this.boss) {
      this.boss.update(this.world, dt);
      if (this.boss) this.bossBar.update(this.boss.health, dt);
      // under 25% hp the dragon's chin keeps dripping
      if (this.boss && this.boss.dragon && this.boss.faceStage === 3 && this.run.elapsedMs >= this.nextBloodDripAtMs) {
        this.nextBloodDripAtMs = this.run.elapsedMs + DRIP.everyMs;
        const p = this.boss.facePoint(FACE.chinY);
        this.bloodDrip.emitParticleAt(p.x, p.y, 1);
      }
    }
    this.waxShots.update(now, dt);
    this.hazards.update(
      now,
      this.player,
      (seg, hw) => polygonHitsBeam(this.playerHitbox(), seg, hw),
      () => this.damagePlayer(),
      (cx, cy, a, r) => polygonHitsWave(this.playerHitbox(), cx, cy, a, r),
    );

    this.recycleOffscreen(this.playerBullets);
    this.recycleOffscreen(this.enemies);
    this.recycleOffscreen(this.enemyBullets);
    this.recycleOffscreen(this.waxShots.group);
    this.updateMagnet(this.coins);
    this.updateMagnet(this.powerups);
    this.recycleOffscreen(this.powerups);
    this.recycleOffscreen(this.coins);

    this.player.setAlpha(isInvincible(this.run.health, now) ? (Math.floor(now / 100) % 2 ? 0.3 : 1) : 1);
    this.shieldRing.setPosition(this.player.x, this.player.y).setVisible(this.run.health.shield);
    this.hud.update(this.run);
  }

  private readAxes(): { x: number; y: number } {
    const right = this.cursors.right.isDown || this.wasd.right.isDown;
    const left = this.cursors.left.isDown || this.wasd.left.isDown;
    const down = this.cursors.down.isDown || this.wasd.down.isDown;
    const up = this.cursors.up.isDown || this.wasd.up.isDown;
    return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
  }

  private updateMovement(): void {
    const now = this.run.elapsedMs;
    const dash = this.run.dash;
    if (isDashing(dash, now)) {
      this.player.setVelocity(dash.dirX * DASH_SPEED_X, dash.dirY * DASH_SPEED);
      if (now >= this.nextGhostAtMs) {
        this.spawnDashGhost();
        this.nextGhostAtMs = now + DASH_GHOST_INTERVAL_MS;
      }
      this.checkDashBump();
      return;
    }

    let { x, y } = this.readAxes();
    if (x !== 0 && y !== 0) {
      x /= Math.SQRT2;
      y /= Math.SQRT2;
    }
    const k = moveSpeedMultiplier(this.run.powerLevel); // Lv22+: x1.2, kept
    this.player.setVelocity(x * PLAYER_SPEED_X * k, y * PLAYER_SPEED_Y * k);
  }

  /** Stops the dash against a screen edge with a small camera shake (ship size never changes). */
  private checkDashBump(): void {
    const dash = this.run.dash;
    if (dash.bumped) return;
    const b = (this.player.body as Phaser.Physics.Arcade.Body).blocked;
    const hit = (dash.dirX < 0 && b.left) || (dash.dirX > 0 && b.right) || (dash.dirY < 0 && b.up) || (dash.dirY > 0 && b.down);
    if (!hit) return;
    this.run.dash = { ...dash, bumped: true, activeUntilMs: this.run.elapsedMs };
    this.player.setVelocity(0, 0);
    this.cameras.main.shake(80, 0.004);
  }

  /** "Swoosh": a fading afterimage left on the dash path. */
  private spawnDashGhost(): void {
    const ghost = this.add.image(this.player.x, this.player.y, this.player.texture.key).setAlpha(0.45).setTint(this.palette.pet).setDepth(9).setScale(PLAYER_SPRITE_SCALE);
    this.tweens.add({ targets: ghost, alpha: 0, duration: 180, onComplete: () => ghost.destroy() });
  }

  private fireWeapon(): void {
    const spec = getWeaponSpec(this.run.powerLevel);
    const texture = BULLET_TEXTURES[spec.look];
    const color = isCrescentLook(spec.look) ? this.palette.crescent[spec.look] : this.palette.playerBullet;
    const volleyId = ++this.volleyCounter;
    // before the loop: it returns early when the pool runs dry
    if (isCrescentLook(spec.look)) {
      this.muzzleFlashAtMs = this.run.elapsedMs;
      this.muzzleFlash.setTint(this.palette.crescent[spec.look]);
      let n = 0; // main lines only (Lv25+ wings carry their own look and come last)
      for (const sh of spec.shots) if (!sh.look) n += 1;
      const spacing = n > 1 ? (spec.shots[n - 1].offsetX - spec.shots[0].offsetX) / (n - 1) : CRESCENT_SPACING_PX;
      this.muzzleFlash.scaleX = (muzzleFlashWidthPx(n, spacing) * PLAYER_ART_SCALE) / (MUZZLE_FLASH.textureWidth * RENDER_SCALE);
    }
    for (const shot of spec.shots) {
      const look = shot.look ?? spec.look;
      const shotTexture = shot.look ? BULLET_TEXTURES[shot.look] : texture;
      const shotColor = shot.look === 'leaf' ? this.palette.leaf : color;
      const bullet = this.playerBullets.get() as Sprite | null;
      if (!bullet) return;
      bullet.enableBody(true, this.player.x + shot.offsetX * PLAYER_ART_SCALE, this.player.y + ((shot.offsetY ?? 0) - 18) * PLAYER_ART_SCALE, true, true);
      // pooled: reset texture, body, rotation and per-shot data every time
      bullet.setTexture(shotTexture).setRotation(0).setScale(PLAYER_SPRITE_SCALE);
      // overlap like the design sheet: outer leaves at the back, inner leaves over them, the capsule in front; Lv25+ wings behind the capsules
      const wing = look === 'wingL' || look === 'wingR';
      bullet.setDepth(wing ? 0 : look !== 'leaf' ? 0.2 : Math.abs(shot.offsetX) > LEAF_OFFSETS_PX[0] ? 0 : 0.1);
      const body = bullet.body as Phaser.Physics.Arcade.Body;
      const hb = BULLET_BODIES[look];
      if (hb) {
        // breath sprites are larger than their hitbox: keep the old bolt/crescent hitbox on the front of the breath.
        // setSize(..., false) keeps the old offset (and clears any old circle body), so always setOffset.
        body.setSize(hb.w, hb.h, false);
        body.setOffset((bullet.width - hb.w) / 2, hb.center ? (bullet.height - hb.h) / 2 : 2 * RENDER_SCALE);
      } else {
        bullet.setBodySize(bullet.width, bullet.height, true); // fallback: whole sprite
      }
      const data: ShotData = { damage: spec.damage, pierce: spec.pierce, hitIds: spec.pierce ? new Set<number>() : null, hitBoss: false, color: shotColor, volleyId };
      bullet.setData('shot', data);
      bullet.setVelocity(0, -spec.speed);
    }
  }

  /** Red orb under each on-screen defender whose shield broke, growing until it fires. */
  private drawDefenderCharges(): void {
    const g = this.defenderCharge.clear();
    const now = this.run.elapsedMs;
    for (const e of this.enemies.getChildren() as Sprite[]) {
      if (!e.active || e.y < 0) continue;
      const st = getEnemyState(e);
      if (st.kind !== 'defender') continue;
      if (!st.shield || (st.shield.up && !st.shield.tough)) continue; // normal shielded defenders do not shoot
      const p = defenderChargeProgress(now, st.nextFireAtMs, DEFENDER.rageChargeMs);
      if (p <= 0) continue;
      g.fillStyle(COLORS.defenderCore, 0.5 + 0.5 * p);
      g.fillCircle(e.x, e.y + 26, (3 + 4 * p) * ENEMY_ART_SCALE);
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(e.x, e.y + 26, (1.5 + 1.5 * p) * ENEMY_ART_SCALE);
    }
  }

  private drawUltWave(): void {
    const flame = ultFlameFrame(this.run.elapsedMs - this.ultWaveAtMs);
    if (flame) this.ultFlame.setVisible(true).setPosition(this.ultWaveX, this.ultWaveY + flame.dy).setScale(flame.scale * PLAYER_SPRITE_SCALE).setAlpha(flame.alpha);
    else if (this.ultFlame.visible) this.ultFlame.setVisible(false);
    const rings = ultWaveRings(this.run.elapsedMs - this.ultWaveAtMs, this.ultWaveFinal);
    if (rings.length === 0) {
      if (this.ultWave.visible) this.ultWave.clear().setVisible(false);
      return;
    }
    this.ultWave.clear().setVisible(true);
    for (const r of rings) {
      this.ultWave.lineStyle(r.lineWidth, r.color, r.alpha);
      this.ultWave.strokeCircle(this.ultWaveX, this.ultWaveY, r.radius);
    }
  }

  private updateMuzzleFlash(): void {
    const f = muzzleFlashFrame(this.run.elapsedMs - this.muzzleFlashAtMs);
    if (!f) {
      this.muzzleFlash.setVisible(false);
      return;
    }
    this.muzzleFlash
      .setVisible(true)
      .setPosition(this.player.x, this.player.y + MUZZLE_FLASH.offsetY * PLAYER_ART_SCALE)
      .setAlpha(f.alpha);
    this.muzzleFlash.scaleY = f.scaleY * PLAYER_SPRITE_SCALE;
  }

  private countActiveKind(kind: ShipKind): number {
    let n = 0;
    for (const e of this.enemies.getChildren() as Sprite[]) if (e.active && getEnemyState(e).kind === kind) n += 1;
    return n;
  }

  private spawnByKind(ct: CycleTime, ctx: { bossAlive: boolean }): void {
    let available = unlockedKinds(ct, ctx);
    // laser snipers on screen: at most 3 until the 2nd boss, 4 afterwards (one laser each)
    const sniperMax = sniperCapApplies(this.run.bossesDefeated, ctx.bossAlive) ? SNIPER.earlyMaxOnScreen : SNIPER.lateMaxOnScreen;
    if (this.countActiveKind('sniper') >= sniperMax) {
      available = available.filter((k) => k !== 'sniper');
    }
    // no snipers while the fortress eye laser runs
    if (this.boss?.eyeLaserBusy(this.run.elapsedMs)) available = available.filter((k) => k !== 'sniper');
    const kind: EnemyKind = available.length ? pickKind(kindWeights(this.diff.pressure, available), Math.random()) : 'normal';
    if (kind === 'mine') spawnMines(this.world);
    else spawnShip(this.world, kind);
  }

  private spawnBoss(cycle: number): void {
    const kind = bossKindForCycle(cycle);
    const boss = new Boss(this.world, kind, cycle);
    this.boss = boss;
    // sprite first, group second: Phaser passes callback args in this order (group-first can swap them)
    this.bossColliders = [
      this.physics.add.overlap(boss.sprite, this.playerBullets, (_b, bullet) => this.onBulletHitBoss(bullet as Sprite), this.bulletHitsBoss),
      this.physics.add.overlap(this.player, boss.sprite, () => this.damagePlayer(), this.playerHitsBoss),
    ];
    // boss fights drop bonuses more often: pull the next one closer (after the boss's own random use).
    // Infinity means "disabled" (e2e only) and stays disabled.
    if (Number.isFinite(this.run.nextBonusAtMs)) {
      this.run.nextBonusAtMs = Math.min(this.run.nextBonusAtMs, this.run.elapsedMs + nextBonusDelayMs(Math.random(), true, this.diff.pressure));
    }
    this.bossBar.show(BOSS_NAMES[kind]);
    this.hud.setTopOffset(BOSS_BAR.hudOffset);
    this.startBossIntro(BOSS_NAMES[kind]);
  }

  /** Freeze the world briefly with a WARNING banner; update() resumes it when the time is up. */
  private startBossIntro(name: string): void {
    if (this.bossIntroMs <= 0) return; // disabled (e2e)
    this.bossIntroLeftMs = this.bossIntroMs;
    this.bossIntroSinceMs = 0;
    this.bossIntroName.setText(`BOSS · ${name}`);
    this.bossIntroLayer.setVisible(true);
    this.physics.pause();
    this.cameras.main.flash(120, 255, 40, 40);
    this.updateBossIntro(0);
  }

  private updateBossIntro(dt: number): void {
    this.bossIntroSinceMs += dt;
    this.bossIntroLeftMs -= dt;
    const f = bossIntroFrame(this.bossIntroSinceMs, this.bossIntroMs);
    if (!f || this.bossIntroLeftMs <= 0) {
      this.bossIntroLeftMs = 0;
      this.bossIntroLayer.setVisible(false);
      this.physics.resume();
      this.cameras.main.shake(250, 0.006);
      return;
    }
    this.bossIntroOverlay.setAlpha(f.overlayAlpha);
    const [top, bottom] = this.bossIntroStripes;
    // top stripe slides in from the left, bottom one from the right
    top.setX(-GAME_WIDTH * (1 - f.stripe));
    bottom.setX(GAME_WIDTH * (1 - f.stripe));
    this.bossIntroTitle.setAlpha(f.textAlpha);
    this.bossIntroName.setAlpha(f.textAlpha);
  }

  private onBulletHitBoss(bullet: Sprite): void {
    if (!bullet.active || !this.boss) return;
    const shot = bullet.getData('shot') as ShotData;
    if (shot.pierce) {
      if (shot.hitBoss) return;
      shot.hitBoss = true;
    } else {
      bullet.disableBody(true, true);
    }
    const now = this.run.elapsedMs;
    if (this.boss.isEntering(now)) return;
    this.hitSpark(bullet.x, bullet.y, shot.color); // after isEntering: no sparks on an invulnerable boss
    // blood sprays to the sides and down from the hit, and the face spurts too (at most every SPRAY.faceEveryMs)
    if (this.boss.kind === 'W') {
      // the waxball: short wax chips and a squeeze, no blood
      this.waxChips.explode(WAXBALL.chips.hit, bullet.x, bullet.y);
      this.boss.squish(now);
    } else {
      this.blood.explode(SPRAY.hitDrops, bullet.x, bullet.y);
      if (now >= this.nextFaceSprayAtMs) {
        this.nextFaceSprayAtMs = now + SPRAY.faceEveryMs;
        const face = this.boss.facePoint(FACE.cy);
        this.blood.explode(SPRAY.faceDrops, face.x, face.y);
      }
    }
    this.run.ultGauge = chargeUlt(this.run.ultGauge, ULT_PER_BOSS_HIT * ultChargeMultiplier(this.run.powerLevel));
    this.damageBoss(shot.damage, now);
  }

  /** All damage to the boss goes through here so it is scored (10 per hp). */
  private damageBoss(amount: number, now: number, ignoreInvuln = false): void {
    if (!this.boss) return;
    const before = this.boss.health.hp;
    const r = this.boss.hit(amount, now, ignoreInvuln);
    const dealt = Math.max(0, before - Math.max(0, r.health.hp));
    this.run.bossDamageCarry += dealt * BOSS_SCORE.perDamage;
    const whole = Math.floor(this.run.bossDamageCarry);
    this.run.bossScore += whole;
    this.run.bossDamageCarry -= whole;
    this.onBossDamaged(r);
  }

  private onBossDamaged(r: BossDamageResult): void {
    if (r.dead) {
      this.onBossDefeated();
      return;
    }
    if (r.phaseChanged) {
      this.hud.flash(r.health.phase === 'FINAL' ? 'FINAL PHASE' : 'PHASE 2');
      this.cameras.main.shake(200, 0.006);
    }
    if (this.boss?.updateFace()) {
      // stage up (75/50/25%): a round burst from the face (the waxball: wax chips)
      if (this.boss.kind === 'W') {
        this.waxBurst.explode(WAXBALL.chips.stage, this.boss.sprite.x, this.boss.sprite.y);
      } else {
        const p = this.boss.facePoint(FACE.cy);
        this.bloodBurst.explode(SPRAY.stageDrops, p.x, p.y);
      }
      this.cameras.main.shake(120, 0.004);
    }
  }

  /** Boss death: the sprite breaks into flying, spinning pieces with a burst of blood (coins and score are handled by the caller). */
  private shatterBoss(boss: Boss): void {
    const s = boss.sprite;
    // the face blood lives in separate overlays: cut the pieces from the baked dead face instead
    if (boss.dragon && this.textures.exists(TextureKeys.BossDragonDead)) s.setTexture(TextureKeys.BossDragonDead);
    const tex = s.texture;
    const src = tex.getSourceImage() as { width: number; height: number };
    const pieces = boss.dragon ? DRAGON_PIECES : gridPieces(src.width, src.height);
    const k = s.scaleX; // same on both axes
    this.bloodBurst.explode(SHATTER.bloodCenter, s.x, s.y);
    for (const p of pieces) {
      const frame = `shatter-${p.name}`;
      if (!tex.has(frame)) tex.add(frame, 0, p.x, p.y, p.w, p.h);
      const dx = p.x + p.w / 2 - src.width / 2;
      const dy = p.y + p.h / 2 - src.height / 2;
      const img = this.physics.add.image(s.x + dx * k, s.y + dy * k, tex.key, frame).setScale(k).setDepth(SHATTER.depth);
      img.setData('bossPiece', true);
      const l = pieceLaunch(dx, dy, Math.random);
      const body = img.body as Phaser.Physics.Arcade.Body;
      body.setVelocity(l.vx, l.vy);
      body.setGravityY(SHATTER.gravityY);
      body.setAngularVelocity(l.spinDeg);
      body.setAllowGravity(true);
      this.bloodBurst.explode(SHATTER.bloodPerPiece, img.x, img.y);
      this.tweens.add({ targets: img, alpha: 0, delay: SHATTER.fadeFromMs, duration: SHATTER.lifeMs - SHATTER.fadeFromMs, onComplete: () => img.destroy() });
    }
  }

  /** Waxball death: the last stage is crushed flat (trembling, blinking white), then pops. */
  private popWaxball(boss: Boss): void {
    const P = WAXBALL.pop;
    const x = boss.sprite.x;
    const y = boss.sprite.y;
    const k = waxballScale();
    const flat = waxScale(0, 1, 0, 0); // fully flattened at 0% hp
    const img = this.add.image(x, y, boss.waxFrameKey()).setDepth(9).setScale(k * flat.sx, k * flat.sy).setData('waxPop', true);
    this.tweens.addCounter({
      from: 0,
      to: P.crushMs,
      duration: P.crushMs,
      onUpdate: (tw) => {
        const ms = tw.getValue() ?? 0;
        const c = crushScale(ms);
        img.setScale(k * flat.sx * c.sx, k * flat.sy * c.sy).setX(x + Phaser.Math.Between(-1, 1) * P.tremblePx * c.k);
        if (c.k >= P.blinkFrom && Math.floor(ms / P.blinkMs) % 2 === 1) img.setTintFill(0xffffff);
        else img.clearTint();
      },
      onComplete: () => this.waxPop(img, x, y),
    });
  }

  /** the pop: flash, shock ring, 4 shell pieces, a big wax burst */
  private waxPop(img: Phaser.GameObjects.Image, x: number, y: number): void {
    const P = WAXBALL.pop;
    const tex = img.texture;
    const src = tex.getSourceImage() as { width: number; height: number };
    const kx = img.scaleX;
    const ky = img.scaleY;
    img.destroy();
    const flash = this.add.circle(x, y, 40, 0xffffff, 0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(12);
    this.tweens.add({ targets: flash, scale: 3.5, alpha: 0, duration: P.flashMs, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
    const ring = this.add.circle(x, y, P.ringR / 5).setStrokeStyle(6, 0xfff0f6, 0.9).setDepth(12);
    this.tweens.add({ targets: ring, scale: 5, alpha: 0, duration: P.ringMs, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    for (const p of gridPieces(src.width, src.height)) {
      const frame = `pop-${p.name}`;
      if (!tex.has(frame)) tex.add(frame, 0, p.x, p.y, p.w, p.h);
      const dx = p.x + p.w / 2 - src.width / 2;
      const dy = p.y + p.h / 2 - src.height / 2;
      const piece = this.physics.add.image(x + dx * kx, y + dy * ky, tex.key, frame).setScale(kx, ky).setDepth(SHATTER.depth);
      piece.setData('bossPiece', true);
      const l = pieceLaunch(dx, dy, Math.random);
      const body = piece.body as Phaser.Physics.Arcade.Body;
      body.setVelocity(l.vx * P.pieceSpeedMul, l.vy * P.pieceSpeedMul);
      body.setGravityY(SHATTER.gravityY);
      body.setAngularVelocity(l.spinDeg);
      body.setAllowGravity(true);
      this.tweens.add({ targets: piece, alpha: 0, delay: SHATTER.fadeFromMs, duration: SHATTER.lifeMs - SHATTER.fadeFromMs, onComplete: () => piece.destroy() });
    }
    this.waxBurst.explode(WAXBALL.chips.pop, x, y);
    this.cameras.main.shake(P.shakeMs, P.shakeIntensity);
  }

  private onBossDefeated(): void {
    if (!this.boss) return;
    this.run.bossesDefeated += 1;
    this.run.lastBossKillAtMs = this.run.elapsedMs;
    const finale = this.finaleOn && isFinalBossKill(this.run.bossesDefeated);
    const reward = bossKillScore(this.run.bossesDefeated);
    this.run.bossScore += reward;
    const bx = this.boss.sprite.x;
    const by = this.boss.sprite.y;
    // the waxball's coins come out with the pop
    if (this.boss.kind === 'W') this.time.delayedCall(WAXBALL.pop.crushMs, () => this.dropCoins(bx, by, COIN.bossCount, true));
    else this.dropCoins(bx, by, COIN.bossCount, true);
    // the next cycle starts at its 35s mark: its boss (75s) comes 40s after this kill
    if (!finale) {
      this.cycleClock = restartCycleAfterBoss(this.cycleClock, this.run.elapsedMs);
      this.prevCycleTime = cycleTimeOf(this.cycleClock, this.run.elapsedMs);
    }
    this.cameras.main.flash(400, 255, 200, 120);
    this.cameras.main.shake(400, 0.01);
    this.bossColliders.forEach((c) => c.destroy());
    this.bossColliders = [];
    this.waxShots.clear(); // the waxball's shots go with it (the pop covers it)
    // fortress drones leave with their boss (no kill credit, no coins)
    for (const e of this.enemies.getChildren() as Sprite[]) {
      if (e.active && getEnemyState(e).kind === 'drone') e.disableBody(true, true);
    }
    if (this.boss.kind === 'W') this.popWaxball(this.boss);
    else this.shatterBoss(this.boss);
    this.boss.destroy();
    this.boss = null;
    this.bossBar.hide();
    this.hud.setTopOffset(0);
    this.hud.flash(`BOSS DEFEATED +${reward}`);
    if (finale) this.startFestival();
  }

  /** Final boss down: clear the field and start the gold festival (no spawns, no damage). */
  private startFestival(): void {
    this.festivalStartMs = this.run.elapsedMs;
    this.festivalSpawned = 0;
    // no kill credit, no coins
    for (const e of this.enemies.getChildren() as Sprite[]) if (e.active) e.disableBody(true, true);
    for (const b of this.enemyBullets.getChildren() as Sprite[]) if (b.active) b.disableBody(true, true);
    this.waxShots.clear();
    this.hud.banner('GOLD FESTIVAL!', this.run.elapsedMs);
  }

  /** Fast coins from the top, no magnet; true once the festival is over and the run ended (CLEAR). */
  private updateFestival(now: number): boolean {
    const since = now - this.festivalStartMs!;
    const due = festivalCoinsDue(since);
    while (this.festivalSpawned < due) {
      this.festivalSpawned += 1;
      this.dropFestivalCoin();
    }
    if (!festivalOver(since)) return false;
    this.endRun(true);
    return true;
  }

  /** One festival coin at a random x above the screen (y=-20 is inside the recycle margin). */
  private dropFestivalCoin(): Sprite | null {
    const coin = this.coins.get() as Sprite | null;
    if (!coin) return null;
    const m = GOLD_FESTIVAL.edgeMarginPx;
    coin.enableBody(true, Phaser.Math.Between(m, GAME_WIDTH - m), -20, true, true);
    coin.setTexture(TextureKeys.Coin).setScale(ENEMY_SPRITE_SCALE).setData('value', 1);
    (coin.body as Phaser.Physics.Arcade.Body).setGravityY(0);
    coin.setAngularVelocity(0).setData('magnet', false).setData('noMagnet', true).setData('autoCollectAtMs', Infinity);
    coin.setVelocity(0, GOLD_FESTIVAL.fallSpeed);
    return coin;
  }

  private fireEnemyBullet(spec: EnemyBulletSpec): Sprite | null {
    const bullet = this.enemyBullets.get() as Sprite | null;
    if (!bullet) return null;
    bullet.enableBody(true, spec.x, spec.y, true, true);
    const body = bullet.body as Phaser.Physics.Arcade.Body;
    if (spec.size === 'large') {
      bullet.setTexture(TextureKeys.EnemyBulletLarge).setRotation(0).setScale(ENEMY_SPRITE_SCALE);
      body.setCircle(12, 2, 2);
    } else if (spec.size === 'meteor') {
      bullet.setTexture(TextureKeys.Meteor).setRotation(0).setScale(ENEMY_SPRITE_SCALE);
      body.setCircle(22, 6, 30); // texture px (HD): ball at (28, 52), world radius ~14
    } else {
      bullet.setTexture(TextureKeys.EnemyBullet).setRotation(0).setScale(ENEMY_SPRITE_SCALE);
      body.setCircle(8, 2, 2); // texture px (HD): world radius 5.2
    }
    const v = this.physics.velocityFromRotation(spec.angleRad, spec.speed);
    bullet.setVelocity(v.x, v.y);
    return bullet;
  }

  /** After the 2nd boss: warning line, then a slow fireball straight down (it is an enemy bullet, so it cannot be shot). */
  private updateMeteors(now: number): void {
    if (!this.meteorOn || !meteorsActive(this.run.bossesDefeated, this.boss !== null)) {
      this.nextMeteorAtMs = now + nextMeteorDelayMs(Math.random()); // the first one comes a while after it turns on
      this.pendingMeteors.length = 0;
      return;
    }
    if (now >= this.nextMeteorAtMs) {
      this.nextMeteorAtMs = now + nextMeteorDelayMs(Math.random());
      this.warnMeteor(meteorX(Math.random(), GAME_WIDTH), now);
    }
    for (let i = this.pendingMeteors.length - 1; i >= 0; i -= 1) {
      const m = this.pendingMeteors[i];
      if (now < m.atMs) continue;
      this.pendingMeteors.splice(i, 1);
      this.fireEnemyBullet({ x: m.x, y: METEOR.startY, angleRad: Math.PI / 2, speed: METEOR.speed, size: 'meteor' });
    }
  }

  private warnMeteor(x: number, now: number): void {
    const atMs = now + METEOR.telegraphMs;
    this.pendingMeteors.push({ x, atMs });
    this.hazards.addTelegraph({ x1: x, y1: 0, x2: x, y2: GAME_HEIGHT }, atMs, undefined, METEOR.color);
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

    const shot = bullet.getData('shot') as ShotData;
    if (shot.hitIds) {
      // piercing: hit each enemy once
      const id = getEnemyState(enemy).spawnId;
      if (shot.hitIds.has(id)) return;
      shot.hitIds.add(id);
    } else {
      bullet.disableBody(true, true);
    }
    this.hitSpark(bullet.x, bullet.y, shot.color);
    if (onEnemyBulletHit(this.world, enemy, shot.damage, shot.volleyId)) this.killEnemy(enemy);
  }

  /** faint hit feedback; silently skipped for an unknown color */
  private hitSpark(x: number, y: number, color: number): void {
    this.sparkEmitters.get(color)?.explode(HIT_SPARK.count, x, y);
  }

  private killEnemy(enemy: Sprite, opts: { chargeUlt?: boolean } = {}): void {
    const { x, y } = enemy; // read before disabling
    const { kind } = getEnemyState(enemy);
    this.run.kills += 1;
    // ultimate kills do not refill the gauge (prevents chaining ultimates)
    if (opts.chargeUlt !== false) this.run.ultGauge = chargeUlt(this.run.ultGauge, ULT_PER_KILL * ultChargeMultiplier(this.run.powerLevel));
    enemy.disableBody(true, true);
    if (shouldDropPowerup(Math.random(), this.diff.pressure)) this.dropPowerup(x, y);
    // after the powerup roll: e2e stubs Math.random in this order
    const n = coinsForKill(kind, Math.random());
    if (n) this.dropCoins(x, y, n, false);
  }

  private dropCoins(x: number, y: number, n: number, scatter: boolean, value = 1): void {
    for (let i = 0; i < n; i += 1) {
      const coin = this.coins.get() as Sprite | null;
      if (!coin) return;
      coin.enableBody(true, x + Phaser.Math.Between(-6, 6), y, true, true);
      // pooled: texture and value are reset every time (a diamond sprite may come back as a coin)
      coin.setTexture(value > 1 ? TextureKeys.Diamond : TextureKeys.Coin).setScale(ENEMY_SPRITE_SCALE).setData('value', value);
      // pooled: reset gravity, spin and magnet state every time
      (coin.body as Phaser.Physics.Arcade.Body).setGravityY(scatter ? COIN.bossGravity : 0);
      coin.setAngularVelocity(0).setData('magnet', false).setData('noMagnet', false);
      // pooled: always overwrite; Infinity = normal coin (60px magnet only)
      coin.setData('autoCollectAtMs', scatter ? this.run.elapsedMs + COIN.bossAutoCollectDelayMs : Infinity);
      if (scatter) {
        coin.setVelocity(
          Phaser.Math.FloatBetween(-COIN.bossScatterVx, COIN.bossScatterVx),
          Phaser.Math.FloatBetween(COIN.bossScatterVyMin, COIN.bossScatterVyMax),
        );
      } else {
        coin.setVelocity(0, COIN.fallSpeed);
      }
    }
  }

  /** Pickups (coins, powerups) within the magnet radius home in on the ship; once caught they keep following (e.g. after a dash). */
  private updateMagnet(group: Phaser.Physics.Arcade.Group): void {
    for (const item of group.getChildren() as Sprite[]) {
      if (!item.active || item.getData('noMagnet') === true) continue; // festival coins: touch only
      const autoAt = item.getData('autoCollectAtMs') as number | undefined;
      // powerups never set autoCollectAtMs (undefined → never auto)
      const caught = item.getData('magnet') === true || (autoAt !== undefined && this.run.elapsedMs >= autoAt);
      const v = coinMagnetVelocity(item, this.player, caught);
      if (!v) continue;
      if (!caught) {
        item.setData('magnet', true);
        (item.body as Phaser.Physics.Arcade.Body).setGravityY(0);
      }
      item.setVelocity(v.vx, v.vy);
    }
  }

  private onPlayerGetCoin(_playerObj: unknown, coinObj: unknown): void {
    const coin = coinObj as Sprite;
    if (!coin.active) return;
    coin.disableBody(true, true);
    const value = (coin.getData('value') as number | undefined) ?? 1;
    this.run.coins += value;
    if (value > 1) this.hud.flash(`DIAMOND +${value}`);
  }

  /** P level cap for the current boss stage; falling P items count toward it. */
  private canDropPower(): boolean {
    const falling = (this.powerups.getChildren() as Sprite[]).filter((p) => p.active && p.getData('kind') === 'power').length;
    const cap = powerLevelCap(this.run.bossesDefeated, this.boss !== null);
    return allowPowerDrop(this.run.powerLevel, falling, cap, MAX_POWER_LEVEL);
  }

  private dropPowerup(x: number, y: number, forced?: PowerupKind): void {
    const atMax = this.run.powerLevel >= MAX_POWER_LEVEL;
    const kind = forced ?? pickPowerupKind(Math.random(), atMax);
    if (kind === 'power' && atMax) {
      this.dropCoins(x, y, 1, false, COIN.diamondValue); // max level: a diamond instead of P
      return;
    }
    if (kind === 'power' && this.powerCapOn && !this.canDropPower()) {
      this.dropCoins(x, y, 1, false); // capped P becomes one coin
      return;
    }
    const powerup = this.powerups.get() as Sprite | null;
    if (!powerup) return;
    if (kind === 'ult') this.run.ultDropped = true;
    powerup.enableBody(true, x, y, true, true);
    // pooled sprites keep their previous texture/data: always reset both
    powerup.setTexture(POWERUP_TEXTURES[kind]).setScale(ENEMY_SPRITE_SCALE);
    powerup.setData('kind', kind);
    powerup.setData('magnet', false); // pooled: a previously caught item must not chase the ship from the top
    powerup.setVelocity(0, POWERUP_FALL_SPEED);
    powerup.setAngularVelocity(0).setRotation(0); // icons fall upright; pooled sprites may keep an old angle
  }

  /** Kill-independent bonus: falls from a random x at the top (y=-20 is inside the recycle margin). */
  private dropBonusPowerup(forced?: PowerupKind): void {
    this.dropPowerup(Phaser.Math.Between(BONUS_DROP.edgeMarginPx, GAME_WIDTH - BONUS_DROP.edgeMarginPx), -20, forced);
  }

  private onPlayerGetPowerup(_playerObj: unknown, powerupObj: unknown): void {
    const powerup = powerupObj as Sprite;
    if (!powerup.active || this.ultIntroOpen) return;
    powerup.disableBody(true, true);
    const kind = powerup.getData('kind') as PowerupKind;
    this.run.counters.items += 1;
    if (kind === 'heal') this.run.counters.heals += 1;
    // safety net (normally unreachable: falling P already count toward the cap)
    if (kind === 'power' && this.powerCapOn && this.run.powerLevel < MAX_POWER_LEVEL
        && this.run.powerLevel >= powerLevelCap(this.run.bossesDefeated, this.boss !== null)) {
      this.run.coins += 1;
      return;
    }
    const result = applyPowerup(
      { powerLevel: this.run.powerLevel, rapidFireUntilMs: this.run.rapidFireUntilMs, health: this.run.health, ultCharges: this.run.ultCharges },
      kind,
      this.run.elapsedMs,
    );
    this.run.rapidFireUntilMs = result.rapidFireUntilMs;
    this.run.health = result.health;
    this.run.ultCharges = result.ultCharges;
    const prevLevel = this.run.powerLevel;
    this.run.powerLevel = result.powerLevel;
    if (reachedEvolution(prevLevel, result.powerLevel)) {
      this.run.ultCharges += 1; // ult evolution: one stored use right away
      if (!this.ultIntroSeen) {
        this.openUltIntro(); // first time on this browser: explain, the popup follows on close
        return;
      }
      this.hud.flash(EVOLUTION_FLASH);
      return;
    }
    this.hud.flash(result.message);
    const banner = result.powerLevel > prevLevel ? evolutionBanner(result.powerLevel) : null;
    if (banner) this.hud.banner(banner, this.run.elapsedMs);
  }

  private openUltIntro(): void {
    this.ultIntroOpen = true;
    this.ultIntroLayer.setVisible(true);
    this.physics.pause();
  }

  /** Click / Enter: remember it on this browser, resume, then the usual popup. */
  private closeUltIntro(): void {
    if (!this.ultIntroOpen) return;
    this.ultIntroOpen = false;
    this.ultIntroLayer.setVisible(false);
    this.ultIntroSeen = true;
    markUltIntroSeen();
    this.physics.resume();
    this.hud.flash(EVOLUTION_FLASH);
  }

  private onPlayerHitEnemy(_playerObj: unknown, enemyObj: unknown): void {
    const enemy = enemyObj as Sprite;
    if (!enemy.active) return;
    // ramming does not count as a kill; immune snipers stay and keep their timeline
    if (!isInvulnerableKind(getEnemyState(enemy).kind)) enemy.disableBody(true, true);
    this.damagePlayer();
  }

  private onPlayerHitBullet(_playerObj: unknown, bulletObj: unknown): void {
    const bullet = bulletObj as Sprite;
    if (!bullet.active) return;
    bullet.disableBody(true, true);
    this.damagePlayer();
  }

  private onPlayerHitWax(_playerObj: unknown, shotObj: unknown): void {
    const shot = shotObj as Sprite;
    if (!shot.active) return;
    // a wave keeps coming down (the hit's invincibility keeps it from hitting every frame)
    if ((shot.getData('wax') as WaxShotData).kind !== 'wave') shot.disableBody(true, true);
    this.damagePlayer();
  }

  private damagePlayer(): void {
    if (this.run.isOver || this.festivalStartMs !== null) return; // the festival is safe
    const result = applyHit(this.run.health, this.run.elapsedMs);
    this.run.health = result.state;
    if (result.damaged || result.shieldBroken) this.run.counters.hits += 1;
    if (result.damaged) this.cameras.main.shake(120, 0.008);
    if (result.shieldBroken) {
      this.hud.flash('SHIELD BREAK');
      this.cameras.main.flash(120, 79, 195, 247);
    }
    if (result.dead) this.endRun();
  }

  private endRun(cleared = false): void {
    this.run.isOver = true;
    this.physics.pause();
    this.muzzleFlash.setVisible(false); // update() stops after game over: don't leave a frozen flash
    this.ultWave.clear().setVisible(false);
    this.ultFlame.setVisible(false);
    this.defenderCharge.clear();
    this.bossIntroLeftMs = 0;
    this.bossIntroLayer.setVisible(false);
    this.ultIntroOpen = false;
    this.ultIntroLayer.setVisible(false);
    if (!cleared) this.player.setTint(0xff0000);
    this.player.setAlpha(1);

    const data: GameOverData = {
      kills: this.run.kills,
      // the server rejects non-integers
      survivalMs: Math.floor(this.run.elapsedMs),
      coins: this.run.coins,
      bossScore: this.run.bossScore,
      cleared,
      counters: { ...this.run.counters },
    };
    this.time.delayedCall(GAME_OVER_DELAY_MS, () => this.scene.start(SceneKeys.GameOver, data));
  }
}
