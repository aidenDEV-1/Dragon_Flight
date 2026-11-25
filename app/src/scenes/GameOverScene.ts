import Phaser from 'phaser';
import { calculateScore } from '@shared/scoring';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';
import { formatClock } from '../logic/format';

export interface GameOverData {
  kills: number;
  survivalMs: number;
  /** true when restoring a result saved before re-login */
  fromPending?: boolean;
}

/** Temporary result screen (score submission and leaderboard are added in T05). */
export class GameOverScene extends Phaser.Scene {
  private result!: GameOverData;

  constructor() {
    super(SceneKeys.GameOver);
  }

  init(data: GameOverData): void {
    this.result = { kills: data.kills, survivalMs: data.survivalMs, fromPending: data.fromPending ?? false };
  }

  create(): void {
    const { kills, survivalMs } = this.result;
    const cx = GAME_WIDTH / 2;
    const text = (y: number, value: string, size: number, color: string = COLORS.text) =>
      this.add.text(cx, y, value, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color }).setOrigin(0.5);

    text(GAME_HEIGHT / 2 - 120, 'GAME OVER', 44, COLORS.danger);
    text(GAME_HEIGHT / 2 - 40, `처치 ${kills}`, 22);
    text(GAME_HEIGHT / 2, `생존 ${formatClock(survivalMs)}`, 22);
    text(GAME_HEIGHT / 2 + 50, `점수 ${calculateScore(kills, survivalMs)}`, 30, COLORS.accent);
    text(GAME_HEIGHT - 60, 'Enter: 다시 하기   ESC: 타이틀', 18, COLORS.muted);

    const kb = this.input.keyboard!;
    kb.once('keydown-ENTER', () => this.scene.start(SceneKeys.Game));
    kb.once('keydown-ESC', () => this.scene.start(SceneKeys.Title));
  }
}
