import Phaser from 'phaser';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_TITLE, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super(SceneKeys.Title);
  }

  create(): void {
    const cx = GAME_WIDTH / 2;

    this.add
      .text(cx, GAME_HEIGHT / 2 - 60, GAME_TITLE, {
        fontFamily: FONT_FAMILY,
        fontSize: '40px',
        fontStyle: 'bold',
        color: COLORS.accent,
      })
      .setOrigin(0.5);

    this.add
      .text(cx, GAME_HEIGHT / 2 + 10, 'Enter / Space 로 시작', {
        fontFamily: FONT_FAMILY,
        fontSize: '20px',
        color: COLORS.text,
      })
      .setOrigin(0.5);

    this.add
      .text(cx, GAME_HEIGHT / 2 + 44, '이동: 방향키 / WASD    일시정지: ESC', {
        fontFamily: FONT_FAMILY,
        fontSize: '15px',
        color: COLORS.muted,
      })
      .setOrigin(0.5);

    // Guard so Enter and Space cannot both start the scene.
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      this.scene.start(SceneKeys.Game);
    };
    const kb = this.input.keyboard!;
    kb.once('keydown-ENTER', start);
    kb.once('keydown-SPACE', start);
  }
}
