import Phaser from 'phaser';
// display fonts, bundled (no external request): Cinzel for the English titles, Nanum Myeongjo for 명예의 전당
import '@fontsource/cinzel/900.css';
import '@fontsource/nanum-myeongjo/800.css';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from './config/constants';
import { RENDER_SCALE } from './logic/artScale';
import { BootScene } from './scenes/BootScene';
import { GameOverScene } from './scenes/GameOverScene';
import { GameScene } from './scenes/GameScene';
import { HallOfFameScene } from './scenes/HallOfFameScene';
import { LoadoutScene } from './scenes/LoadoutScene';
import { PauseScene } from './scenes/PauseScene';
import { ShopScene } from './scenes/ShopScene';
import { TitleScene } from './scenes/TitleScene';

// every scene.add.text renders at the canvas resolution (the camera zooms the 720x768 world by RENDER_SCALE)
const addText = Phaser.GameObjects.GameObjectFactory.prototype.text;
Phaser.GameObjects.GameObjectFactory.prototype.text = function (this: Phaser.GameObjects.GameObjectFactory, ...args: Parameters<typeof addText>) {
  return addText.apply(this, args).setResolution(RENDER_SCALE);
};

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH * RENDER_SCALE,
  height: GAME_HEIGHT * RENDER_SCALE,
  backgroundColor: COLORS.background,
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 }, debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, ShopScene, HallOfFameScene, LoadoutScene, GameScene, PauseScene, GameOverScene],
});

// Dev-only hook for local automated checks; stripped from production builds.
if (import.meta.env.DEV) {
  (window as unknown as { __SKY_GAME__?: Phaser.Game }).__SKY_GAME__ = game;
}
