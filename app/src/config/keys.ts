export const SceneKeys = {
  Boot: 'Boot',
  Title: 'Title',
  Loadout: 'Loadout',
  Game: 'Game',
  Pause: 'Pause',
  GameOver: 'GameOver',
  Shop: 'Shop',
  HallOfFame: 'HallOfFame',
} as const;

/** Phaser animation keys (created in BootScene). */
export const AnimKeys = { DragonFly: 'dragon-fly' } as const;

/** Generated in BootScene; swap for image assets later by loading files under the same keys. */
export const TextureKeys = {
  PlayerF1: 'player-f1',
  PlayerF2: 'player-f2',
  PlayerF3: 'player-f3',
  UltFlame: 'ult-dragon-flame',
  Player: 'player',
  Enemy: 'enemy',
  EnemyCharger: 'enemy-charger',
  EnemyDefender: 'enemy-defender',
  EnemySniper: 'enemy-sniper',
  EnemyDrone: 'enemy-drone',
  Meteor: 'bullet-meteor',
  EnemyDefenderS2: 'enemy-defender-s2',
  EnemyDefenderS1: 'enemy-defender-s1',
  EnemyDefenderBroken: 'enemy-defender-broken',
  PlayerBullet: 'bullet-player',
  PlayerBolt5: 'bullet-player-5',
  PlayerBolt6: 'bullet-player-6',
  PlayerBolt7: 'bullet-player-7',
  Leaf: 'bullet-leaf',
  Crescent: 'bullet-crescent',
  CrescentAmber: 'bullet-crescent-amber',
  CrescentOrange: 'bullet-crescent-orange',
  CrescentEmber: 'bullet-crescent-ember',
  CrescentBlaze: 'bullet-crescent-blaze',
  CrescentInferno: 'bullet-crescent-inferno',
  DragonBreath17: 'bullet-dragon-17',
  DragonBreath18: 'bullet-dragon-18',
  DragonBreath19: 'bullet-dragon-19',
  DragonBreath20: 'bullet-dragon-20',
  DragonBreath21: 'bullet-dragon-21',
  WingL: 'bullet-wing-l',
  WingR: 'bullet-wing-r',
  Coin: 'coin',
  Diamond: 'diamond',
  MuzzleFlash: 'fx-muzzle-flash',
  Spark: 'fx-spark',
  EnemyBullet: 'bullet-enemy',
  EnemyBulletLarge: 'bullet-enemy-large',
  Powerup: 'powerup',
  PowerupShield: 'powerup-shield',
  PowerupHeal: 'powerup-heal',
  PowerupUlt: 'powerup-ult',
  BossA: 'boss-a',
  BossB: 'boss-b',
  BossDragon: 'boss-dragon',
  BossBlood1: 'boss-dragon-blood-1',
  BossBlood2: 'boss-dragon-blood-2',
  BossBlood3: 'boss-dragon-blood-3',
  BossBlood4: 'boss-dragon-blood-4',
  BossDragonDead: 'boss-dragon-dead',
  BossW: 'boss-w', // drawn waxball (no art files)
  BossWax1: 'boss-waxball-1',
  BossWax2: 'boss-waxball-2',
  BossWax3: 'boss-waxball-3',
  BossWax4: 'boss-waxball-4',
  BossWax5: 'boss-waxball-5',
  WaxChip: 'wax-chip',
  WaxShard: 'wax-shard',
  WaxCapsule: 'wax-capsule',
  WaxWave: 'wax-wave',
  BloodDrop: 'blood-drop',
  BloodStreak: 'blood-streak',
  ScreenTitle: 'screen-title',
  ScreenShop: 'screen-shop',
  ShopEgg: 'shop-egg',
  ShopShield: 'shop-shield',
  ShopUlt: 'shop-ult',
  ShopGlow: 'shop-glow', // soft round dot made in ShopScene (summon particles)
  ScreenHofRank: 'screen-hof-rank',
  ScreenHofRecords: 'screen-hof-records',
  Starfield: 'starfield',
} as const;

/** face blood overlays 1..4 (hp 75/50/25/0%) and Codex fountains 1..4 (hp 75/50/25/break) */
export const BOSS_BLOOD_KEYS = [TextureKeys.BossBlood1, TextureKeys.BossBlood2, TextureKeys.BossBlood3, TextureKeys.BossBlood4] as const;

/** waxball HP stages 100/75/50/25/0% (gitignored app/src/assets/boss/waxball-1..5.png) */
export const WAX_FRAME_KEYS = [TextureKeys.BossWax1, TextureKeys.BossWax2, TextureKeys.BossWax3, TextureKeys.BossWax4, TextureKeys.BossWax5] as const;

/** shop portrait of a dragon at a stage (app/public/assets/skins/<skin>/shop-<stage>.png, loaded by ShopScene) */
export const dragonPortraitKey = (skin: string, stage: number): string => `shop-dragon-${skin}-${stage}`;
