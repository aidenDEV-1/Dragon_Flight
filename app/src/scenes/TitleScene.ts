import Phaser from 'phaser';
import { COLORS, FONT_FAMILY, GAME_TITLE, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';
import { formatClock } from '../logic/format';
import { loadLocalBest } from '../logic/localBest';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super(SceneKeys.Title);
  }

  create(): void {
    const cx = GAME_WIDTH / 2;
    const text = (y: number, value: string, size: number, color: string, bold = false) =>
      this.add
        .text(cx, y, value, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' })
        .setOrigin(0.5);

    text(120, GAME_TITLE, 40, COLORS.accent, true);
    text(200, 'Enter / Space 로 시작', 20, COLORS.text);
    text(232, '이동: 방향키 / WASD    일시정지: ESC', 15, COLORS.muted);
    text(256, '대쉬: Shift (방향키와 함께)    궁극기: Space', 15, COLORS.muted);

    const best = loadLocalBest();
    text(
      310,
      best ? `내 최고 기록 ${best.score}점  (처치 ${best.kills} · ${formatClock(best.survivalMs)})` : '아직 기록이 없습니다',
      18,
      best ? COLORS.accent : COLORS.muted,
    );

    // Guard so Enter and Space cannot both start the scene.
    const kb = this.input.keyboard!;
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      this.scene.start(SceneKeys.Game);
    };
    kb.once('keydown-ENTER', start);
    kb.once('keydown-SPACE', start);
  }
}
