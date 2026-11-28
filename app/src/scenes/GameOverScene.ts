import Phaser from 'phaser';
import { calculateScore } from '@shared/scoring';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';
import { formatClock } from '../logic/format';
import { recordLocalBest } from '../logic/localBest';

export interface GameOverData {
  kills: number;
  survivalMs: number;
}

export class GameOverScene extends Phaser.Scene {
  private data_!: GameOverData;

  constructor() {
    super(SceneKeys.GameOver);
  }

  init(data: GameOverData): void {
    this.data_ = { kills: data.kills, survivalMs: data.survivalMs };
  }

  create(): void {
    const { kills, survivalMs } = this.data_;
    const cx = GAME_WIDTH / 2;
    const text = (y: number, value: string, size: number, color: string, bold = false) =>
      this.add
        .text(cx, y, value, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' })
        .setOrigin(0.5);

    text(80, 'GAME OVER', 44, COLORS.danger, true);
    text(140, `처치 ${kills}   생존 ${formatClock(survivalMs, true)}`, 20, COLORS.text);
    text(175, `점수 ${calculateScore(kills, survivalMs)}`, 30, COLORS.text, true);

    const { best, isNewBest } = recordLocalBest(this.data_);
    const bestText = text(215, isNewBest ? 'NEW BEST!' : `최고 기록 ${best.score}점`, 22, COLORS.accent, true);
    if (isNewBest) this.tweens.add({ targets: bestText, alpha: 0.2, yoyo: true, repeat: -1, duration: 400 });

    text(GAME_HEIGHT - 40, 'Enter: 다시 하기   ESC: 타이틀', 18, COLORS.muted);

    const kb = this.input.keyboard!;
    kb.once('keydown-ENTER', () => this.scene.start(SceneKeys.Game));
    kb.once('keydown-ESC', () => this.scene.start(SceneKeys.Title));
  }
}
