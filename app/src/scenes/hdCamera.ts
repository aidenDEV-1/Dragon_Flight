import Phaser from 'phaser';
import { RENDER_SCALE } from '../logic/artScale';

/** Shows the 720x768 world on the 2x canvas: world (x, y) -> canvas (x*2, y*2). Call first in every displaying scene's create(). */
export function useHdCamera(scene: Phaser.Scene): void {
  scene.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
}
