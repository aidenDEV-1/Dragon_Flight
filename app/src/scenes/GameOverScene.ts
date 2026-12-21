import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { calculateScore } from '@shared/scoring';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';
import { formatClock } from '../logic/format';
import { depositCoins } from '../logic/coinBank';
import { recordLocalBest } from '../logic/localBest';
import { createCounters, recordRun, type RunCounters } from '../logic/hallOfFame';
import { submitRun } from '../logic/rankingApi';

export interface GameOverData {
  kills: number;
  survivalMs: number;
  /** coins picked up this run */
  coins: number;
  /** boss damage × 10 + kill rewards */
  bossScore: number;
  /** the final boss fell and the gold festival ended */
  cleared?: boolean;
  /** hall of fame counters (missing = zeros) */
  counters?: RunCounters;
}

export class GameOverScene extends Phaser.Scene {
  private data_!: GameOverData & { counters: RunCounters };
  /** e2e: the company rank line (empty until the API answers) */
  rankText!: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKeys.GameOver);
  }

  init(data: GameOverData): void {
    this.data_ = { kills: data.kills, survivalMs: data.survivalMs, coins: data.coins ?? 0, bossScore: data.bossScore ?? 0, cleared: data.cleared === true, counters: { ...createCounters(), ...(data.counters ?? {}) } };
  }

  create(): void {
    useHdCamera(this);
    const { kills, survivalMs, coins, bossScore, cleared } = this.data_;
    const cx = GAME_WIDTH / 2;
    const text = (y: number, value: string, size: number, color: string, bold = false) =>
      this.add
        .text(cx, y, value, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' })
        .setOrigin(0.5);

    text(80, cleared ? 'CLEAR!' : 'GAME OVER', 44, cleared ? COLORS.accent : COLORS.danger, true);
    text(140, `처치 ${kills}   생존 ${formatClock(survivalMs, true)}   보스 ${bossScore}`, 20, COLORS.text);
    text(175, `점수 ${calculateScore(kills, survivalMs, bossScore)}`, 30, COLORS.text, true);

    // score and best ignore coins
    const { best, isNewBest } = recordLocalBest({ kills, survivalMs, bossScore });
    // hall of fame (this browser): top 7 runs + best counters; once per game-over screen like the coin deposit
    recordRun({ score: calculateScore(kills, survivalMs, bossScore), kills, survivalMs, atMs: Date.now(), cleared: cleared === true }, this.data_.counters);
    const bestText = text(215, isNewBest ? 'NEW BEST!' : `최고 기록 ${best.score}점`, 22, COLORS.accent, true);
    if (isNewBest) this.tweens.add({ targets: bestText, alpha: 0.2, yoyo: true, repeat: -1, duration: 400 });

    // deposit once per game-over screen (create runs once per visit)
    const total = depositCoins(coins);
    text(250, `코인 +${coins}   (보유 ${total})`, 18, COLORS.accent);

    // company ranking (Azure): sent once per game-over screen; nothing shows when there is no API (local dev)
    this.rankText = text(285, '', 17, COLORS.muted);
    const rankText = this.rankText;
    void submitRun({ kills: Math.round(kills), survivalMs: Math.round(survivalMs), bossScore: Math.round(bossScore) }).then((res) => {
      if (!res || !rankText.scene) return; // failed, or the scene already left (the text was destroyed)
      rankText.setText(`사내 순위 ${res.rank}위${res.isNewBest ? '  (내 최고 기록 갱신!)' : ''}`).setColor(COLORS.accent);
    });

    text(GAME_HEIGHT - 40, 'Enter: 다시 하기   ESC: 타이틀', 18, COLORS.muted);

    const kb = this.input.keyboard!;
    kb.once('keydown-ENTER', () => this.scene.start(SceneKeys.Loadout));
    kb.once('keydown-ESC', () => this.scene.start(SceneKeys.Title));
  }
}
