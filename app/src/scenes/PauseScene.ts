import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';

/** Overlay launched on top of the paused GameScene. */
export class PauseScene extends Phaser.Scene {
  constructor() {
    super(SceneKeys.Pause);
  }

  create(): void {
    useHdCamera(this);
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setOrigin(0);
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 20, '일시정지', {
        fontFamily: FONT_FAMILY,
        fontSize: '40px',
        fontStyle: 'bold',
        color: COLORS.text,
      })
      .setOrigin(0.5);
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 30, 'ESC: 계속하기', {
        fontFamily: FONT_FAMILY,
        fontSize: '20px',
        color: COLORS.muted,
      })
      .setOrigin(0.5);

    // Registered after the ESC keydown that opened this overlay, so it does not resume immediately.
    this.input.keyboard!.once('keydown-ESC', () => {
      this.scene.resume(SceneKeys.Game);
      this.scene.stop();
    });
  }
}
