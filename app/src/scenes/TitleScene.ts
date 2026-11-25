import Phaser from 'phaser';
import { COLORS, FONT_FAMILY, GAME_TITLE, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';
import { fetchLeaderboard, redirectToLogin } from '../net/apiClient';
import { createPendingStore } from '../net/pendingResult';
import { LeaderboardView } from '../ui/LeaderboardView';
import type { GameOverData } from './GameOverScene';

export class TitleScene extends Phaser.Scene {
  /** Increments per create(); async callbacks from an older visit compare against it and bail out. */
  private visit = 0;

  constructor() {
    super(SceneKeys.Title);
  }

  create(): void {
    // A result kept before re-login: go straight to the result screen to submit it.
    const pending = createPendingStore().load();
    if (pending) {
      const data: GameOverData = { ...pending, fromPending: true };
      this.scene.start(SceneKeys.GameOver, data);
      return;
    }

    const visit = ++this.visit;
    const cx = GAME_WIDTH / 2;
    const text = (y: number, value: string, size: number, color: string, bold = false) =>
      this.add
        .text(cx, y, value, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' })
        .setOrigin(0.5);

    text(120, GAME_TITLE, 40, COLORS.accent, true);
    text(200, 'Enter / Space 로 시작', 20, COLORS.text);
    text(232, '이동: 방향키 / WASD    일시정지: ESC', 15, COLORS.muted);

    const board = new LeaderboardView(this, 20, 290, GAME_WIDTH - 40);
    board.showLoading();

    const kb = this.input.keyboard!;
    void fetchLeaderboard().then((res) => {
      if (visit !== this.visit || !this.scene.isActive()) return;
      if (res.ok) {
        board.render(res.data);
      } else if (res.reason === 'UNAUTHENTICATED') {
        board.showError('로그인이 만료되었습니다. L 키로 다시 로그인');
        kb.once('keydown-L', redirectToLogin);
      } else {
        board.showError('랭킹을 불러오지 못했습니다.');
      }
    });

    // Guard so Enter and Space cannot both start the scene.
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
