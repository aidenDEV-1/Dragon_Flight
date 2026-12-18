import Phaser from 'phaser';
import { AnimKeys, TextureKeys } from '../config/keys';
import { SKIN_IDS, type DragonStage, type SkinId, type SkinLook } from '../logic/skins';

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

  /** the 4 flight frames: they follow the chosen stage (assets/skins/<skin>/stage-<n>/), the rest follows the skin only */
  export const FLIGHT_KEYS: readonly string[] = [TextureKeys.Player, TextureKeys.PlayerF1, TextureKeys.PlayerF2, TextureKeys.PlayerF3];

  /** game registry: which look the textures above hold now, as lookId() (unset = 'violet:1' from the boot) */
  export const LOADED_SKIN_KEY = 'loadedSkin';
  export const lookId = (look: SkinLook): string => `${look.skin}:${look.stage}`;
  export function parseLookId(id: unknown): SkinLook {
    const [skin, stage] = typeof id === 'string' ? id.split(':') : [];
    const n = Number(stage);
    return (SKIN_IDS as readonly string[]).includes(skin) && (n === 1 || n === 2 || n === 3)
      ? { skin: skin as SkinId, stage: n as DragonStage }
      : { skin: 'violet', stage: 1 };
  }

  export function skinAssetDir(skin: SkinId): string {
    return skin === 'violet' ? 'assets/sprites/' : `assets/skins/${skin}/`;
  }

  export function skinFileUrl(look: SkinLook, key: string, file: string): string {
    if (look.stage > 1 && FLIGHT_KEYS.includes(key)) return `assets/skins/${look.skin}/stage-${look.stage}/${file}`;
    return `${skinAssetDir(look.skin)}${file}`;
  }

  /** BootScene: a look under the real keys (violet stage I) */
  export function loadSkinTextures(load: Phaser.Loader.LoaderPlugin, look: SkinLook): void {
    for (const [key, file] of SKIN_TEXTURE_FILES) load.image(key, skinFileUrl(look, key, file));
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

  const tmpKey = (key: string, look: SkinLook) => `${key}@${lookId(look)}`;
  const loadedLook = (scene: Phaser.Scene) => parseLookId(scene.registry.get(LOADED_SKIN_KEY));

  /** GameScene.preload: queue the equipped look under temporary keys when it is not the one loaded. */
  export function queueSkinSwap(scene: Phaser.Scene, look: SkinLook): void {
    if (lookId(loadedLook(scene)) === lookId(look)) return;
    for (const [key, file] of SKIN_TEXTURE_FILES) {
      if (!scene.textures.exists(tmpKey(key, look))) scene.load.image(tmpKey(key, look), skinFileUrl(look, key, file));
    }
  }

  /**
   * GameScene.create (first thing): when all 23 temporary textures arrived, they replace the real keys.
   * Otherwise (a file failed) the loaded look stays and the leftovers are dropped. Returns the look now loaded.
   */
  export function finishSkinSwap(scene: Phaser.Scene, look: SkinLook): SkinLook {
    const loaded = loadedLook(scene);
    if (lookId(loaded) === lookId(look)) return loaded;
    const tmps = SKIN_TEXTURE_FILES.map(([key]) => tmpKey(key, look));
    if (!tmps.every((t) => scene.textures.exists(t))) {
      for (const t of tmps) if (scene.textures.exists(t)) scene.textures.remove(t);
      console.warn(`skin ${lookId(look)}: some images failed to load, keeping ${lookId(loaded)}`);
      return loaded;
    }
    SKIN_TEXTURE_FILES.forEach(([key], i) => {
      if (scene.textures.exists(key)) scene.textures.remove(key);
      scene.textures.renameTexture(tmps[i], key);
    });
    createDragonFlyAnim(scene.anims);
    scene.registry.set(LOADED_SKIN_KEY, lookId(look));
    return look;
  }
  