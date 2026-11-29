export const SceneKeys = {
  Boot: 'Boot',
  Title: 'Title',
  Game: 'Game',
  Pause: 'Pause',
  GameOver: 'GameOver',
} as const;

/** Generated in BootScene; swap for image assets later by loading files under the same keys. */
export const TextureKeys = {
  Player: 'player',
  Enemy: 'enemy',
  EnemyCharger: 'enemy-charger',
  EnemyDefender: 'enemy-defender',
  EnemySniper: 'enemy-sniper',
  EnemyDefenderBroken: 'enemy-defender-broken',
  PlayerBullet: 'bullet-player',
  EnemyBullet: 'bullet-enemy',
  EnemyBulletLarge: 'bullet-enemy-large',
  EnemyMissile: 'bullet-enemy-missile',
  Powerup: 'powerup',
  PowerupShield: 'powerup-shield',
  PowerupHeal: 'powerup-heal',
  BossA: 'boss-a',
  BossB: 'boss-b',
  Starfield: 'starfield',
} as const;
