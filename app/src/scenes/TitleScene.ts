import Phaser from 'phaser';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_TITLE, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super(SceneKeys.Title);
  }

  create(): void {
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 40, GAME_TITLE, {
        fontFamily: FONT_FAMILY,
        fontSize: '40px',
        fontStyle: 'bold',
        color: COLORS.accent,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 20, '준비 중…', {
        fontFamily: FONT_FAMILY,
        fontSize: '20px',
        color: COLORS.text,
      })
      .setOrigin(0.5);
  }
}
