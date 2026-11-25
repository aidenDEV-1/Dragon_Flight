import Phaser from 'phaser';
import { calculateScore, type GameResult } from '@shared/scoring';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';
import { formatClock } from '../logic/format';
import { fetchLeaderboard, redirectToLogin, submitScore } from '../net/apiClient';
import { createPendingStore, PendingStore } from '../net/pendingResult';
import { LeaderboardView } from '../ui/LeaderboardView';

export interface GameOverData {
  kills: number;
  survivalMs: number;
  /** true when restoring a result saved before re-login */
  fromPending?: boolean;
}

type SubmitState = 'idle' | 'submitting' | 'done' | 'failed' | 'unauthenticated';

export class GameOverScene extends Phaser.Scene {
  // Reset in init(): the scene instance is reused between runs.
  private result!: GameResult;
  private fromPending!: boolean;
  private submitState!: SubmitState;
  private pendingStore!: PendingStore;
  private bestText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private board!: LeaderboardView;
  /** Increments per create(); responses for an older visit are ignored. */
  private visit = 0;

  constructor() {
    super(SceneKeys.GameOver);
  }

  init(data: GameOverData): void {
    this.result = { kills: data.kills, survivalMs: data.survivalMs };
    this.fromPending = data.fromPending ?? false;
    this.submitState = 'idle';
    this.pendingStore = createPendingStore();
  }

  create(): void {
    this.visit += 1;
    const { kills, survivalMs } = this.result;
    const cx = GAME_WIDTH / 2;
    const text = (y: number, value: string, size: number, color: string, bold = false) =>
      this.add
        .text(cx, y, value, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' })
        .setOrigin(0.5);

    if (this.fromPending) text(40, '로그인 전 기록을 저장합니다', 15, COLORS.muted);
    text(80, 'GAME OVER', 44, COLORS.danger, true);
    text(140, `처치 ${kills}   생존 ${formatClock(survivalMs, true)}`, 20, COLORS.text);
    text(175, `점수 ${calculateScore(kills, survivalMs)}`, 30, COLORS.text, true);
    this.bestText = text(215, '', 22, COLORS.accent, true);
    this.statusText = text(245, '', 16, COLORS.text);
    this.board = new LeaderboardView(this, 20, 280, GAME_WIDTH - 40);
    text(GAME_HEIGHT - 40, 'Enter: 다시 하기   ESC: 타이틀', 18, COLORS.muted);

    const kb = this.input.keyboard!;
    // on() (not once()): R may be pressed several times; the keyboard plugin drops listeners on scene shutdown.
    kb.on('keydown-R', () => {
      if (this.submitState === 'failed') void this.submit();
    });
    kb.on('keydown-L', () => {
      if (this.submitState === 'unauthenticated') redirectToLogin();
    });
    // Leaving while a request is in flight is blocked, so callbacks never touch a stale screen.
    kb.on('keydown-ENTER', () => {
      if (this.submitState !== 'submitting') this.scene.start(SceneKeys.Game);
    });
    kb.on('keydown-ESC', () => {
      if (this.submitState !== 'submitting') this.scene.start(SceneKeys.Title);
    });

    void this.submit();
  }

  private isCurrent(visit: number): boolean {
    return visit === this.visit && this.scene.isActive();
  }

  private async submit(): Promise<void> {
    if (this.submitState === 'submitting' || this.submitState === 'done') return;
    const visit = this.visit;
    this.submitState = 'submitting';
    this.statusText.setText('기록 저장 중…').setColor(COLORS.text);
    this.board.showLoading();

    const res = await submitScore(this.result);
    if (!this.isCurrent(visit)) return;

    if (res.ok) {
      this.submitState = 'done';
      this.pendingStore.clear();
      const { isNewBest, best, rank } = res.data;
      if (isNewBest) {
        this.bestText.setText('NEW BEST!');
        this.tweens.add({ targets: this.bestText, alpha: 0.2, yoyo: true, repeat: -1, duration: 400 });
      } else {
        this.bestText.setText(`최고 기록 ${best.score}점`);
      }
      this.statusText.setText(`내 순위 #${rank}`).setColor(COLORS.text);

      const board = await fetchLeaderboard();
      if (!this.isCurrent(visit)) return;
      // the score itself is saved, so do not offer a re-submit here
      if (board.ok) this.board.render(board.data);
      else this.board.showError('랭킹을 불러오지 못했습니다.');
      return;
    }

    if (res.reason === 'UNAUTHENTICATED') {
      this.submitState = 'unauthenticated';
      this.pendingStore.save(this.result);
      this.statusText.setText('로그인이 만료되었습니다. L: 다시 로그인 (기록은 보관됨)').setColor(COLORS.danger);
      this.board.showError('로그인 후 기록이 자동 저장됩니다.');
      return;
    }

    this.submitState = 'failed';
    const kind = res.reason === 'NETWORK' ? '네트워크' : '서버';
    this.statusText
      .setText(`저장 실패(${kind} 오류). R: 다시 제출\n(나가면 이 기록은 저장되지 않습니다)`)
      .setColor(COLORS.danger)
      .setAlign('center');
    this.board.showError('랭킹을 불러오지 못했습니다.');
  }
}
