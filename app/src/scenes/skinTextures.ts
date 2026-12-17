import Phaser from 'phaser';
import { AnimKeys, TextureKeys } from '../config/keys';
import type { SkinId } from '../logic/skins';

/** texture key -> file name: the 23 images that change with the dragon skin (same names in every skin folder) */
export const SKIN_TEXTURE_FILES: ReadonlyArray<readonly [string, string]> = [
  [TextureKeys.Player, 'player-dragon-0.png'],
  [TextureKeys.PlayerF1, 'player-dragon-1.png'],
  [TextureKeys.PlayerF2, 'player-dragon-2.png'],
  [TextureKeys.PlayerF3, 'player-dragon-3.png'],
  [TextureKeys.UltFlame, 'ult-dragon-flame.png'],
  [TextureKeys.PlayerBullet, 'breath-early-1.png'],
  [TextureKeys.PlayerBolt5, 'breath-early-6.png'],
  [TextureKeys.PlayerBolt6, 'breath-early-7.png'],
  [TextureKeys.PlayerBolt7, 'breath-early-8.png'],
  [TextureKeys.Leaf, 'breath-leaf.png'],
  [TextureKeys.Crescent, 'breath-evo-3.png'],
  [TextureKeys.CrescentAmber, 'breath-evo-4.png'],
  [TextureKeys.CrescentOrange, 'breath-evo-5.png'],
  [TextureKeys.CrescentEmber, 'breath-evo-14.png'],
  [TextureKeys.CrescentBlaze, 'breath-evo-15.png'],
  [TextureKeys.CrescentInferno, 'breath-evo-16.png'],
  [TextureKeys.DragonBreath17, 'breath-dragon-17.png'],
  [TextureKeys.DragonBreath18, 'breath-dragon-18.png'],
  [TextureKeys.DragonBreath19, 'breath-dragon-19.png'],
  [TextureKeys.DragonBreath20, 'breath-dragon-20.png'],
  [TextureKeys.DragonBreath21, 'breath-dragon-21.png'],
  [TextureKeys.WingL, 'breath-wing-l.png'],
  [TextureKeys.WingR, 'breath-wing-r.png'],
];

/** game registry: which skin the textures above hold now (unset = violet from the boot) */
export const LOADED_SKIN_KEY = 'loadedSkin';

export function skinAssetDir(skin: SkinId): string {
  return skin === 'violet' ? 'assets/sprites/' : `assets/skins/${skin}/`;
}

/** BootScene: the violet set under the real keys */
export function loadSkinTextures(load: Phaser.Loader.LoaderPlugin, skin: SkinId): void {
  for (const [key, file] of SKIN_TEXTURE_FILES) load.image(key, `${skinAssetDir(skin)}${file}`);
}

/** (Re)builds the 4-frame flight animation: its frames point at the texture objects, so it must follow a swap. */
export function createDragonFlyAnim(anims: Phaser.Animations.AnimationManager): void {
  if (anims.exists(AnimKeys.DragonFly)) anims.remove(AnimKeys.DragonFly);
  anims.create({
    key: AnimKeys.DragonFly,
    frames: [TextureKeys.Player, TextureKeys.PlayerF1, TextureKeys.PlayerF2, TextureKeys.PlayerF3].map((key) => ({ key })),
    frameRate: 10,
    repeat: -1,
  });
}

const tmpKey = (key: string, skin: SkinId) => `${key}@${skin}`;

/** GameScene.preload: queue the equipped skin under temporary keys when it is not the one loaded. */
export function queueSkinSwap(scene: Phaser.Scene, skin: SkinId): void {
  const loaded = (scene.registry.get(LOADED_SKIN_KEY) as SkinId | undefined) ?? 'violet';
  if (loaded === skin) return;
  for (const [key, file] of SKIN_TEXTURE_FILES) {
    if (!scene.textures.exists(tmpKey(key, skin))) scene.load.image(tmpKey(key, skin), `${skinAssetDir(skin)}${file}`);
  }
}

/**
 * GameScene.create (first thing): when all 23 temporary textures arrived, they replace the real keys.
 * Otherwise (a file failed) the loaded skin stays and the leftovers are dropped. Returns the skin now loaded.
 */
export function finishSkinSwap(scene: Phaser.Scene, skin: SkinId): SkinId {
  const loaded = (scene.registry.get(LOADED_SKIN_KEY) as SkinId | undefined) ?? 'violet';
  if (loaded === skin) return loaded;
  const tmps = SKIN_TEXTURE_FILES.map(([key]) => tmpKey(key, skin));
  if (!tmps.every((t) => scene.textures.exists(t))) {
    for (const t of tmps) if (scene.textures.exists(t)) scene.textures.remove(t);
    console.warn(`skin ${skin}: some images failed to load, keeping ${loaded}`);
    return loaded;
  }
  SKIN_TEXTURE_FILES.forEach(([key], i) => {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    scene.textures.renameTexture(tmps[i], key);
  });
  createDragonFlyAnim(scene.anims);
  scene.registry.set(LOADED_SKIN_KEY, skin);
  return skin;
}
