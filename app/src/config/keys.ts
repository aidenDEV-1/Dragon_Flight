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
  PlayerBullet: 'bullet-player',
  EnemyBullet: 'bullet-enemy',
  Powerup: 'powerup',
  PowerupShield: 'powerup-shield',
  PowerupHeal: 'powerup-heal',
  Starfield: 'starfield',
} as const;
