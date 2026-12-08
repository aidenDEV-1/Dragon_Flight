// Pure: must not import phaser.

/** The canvas is drawn at this multiple of the 720x768 world (camera zoom); textures marked HD are drawn at this pixel density. */
export const RENDER_SCALE = 2;

/** dragon, pet, ultimate flame, every player shot: drawn this much bigger than the original 1x art (hitboxes too) */
export const PLAYER_ART_SCALE = 1.4;
/** sprite scale for an HD (density RENDER_SCALE) player texture */
export const PLAYER_SPRITE_SCALE = PLAYER_ART_SCALE / RENDER_SCALE;

/** enemies, bosses, enemy bullets, items, coins: drawn this much bigger than the original 1x art (hitboxes too) */
export const ENEMY_ART_SCALE = 1.3;
/** sprite scale for an HD (density RENDER_SCALE) enemy-side texture */
export const ENEMY_SPRITE_SCALE = ENEMY_ART_SCALE / RENDER_SCALE;
