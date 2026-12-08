import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { COLORS, FONT_FAMILY, GAME_TITLE, GAME_WIDTH } from '../config/constants';
import { SceneKeys } from '../config/keys';
import { formatClock } from '../logic/format';
import { loadCoinBank } from '../logic/coinBank';
import { loadLocalBest } from '../logic/localBest';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super(SceneKeys.Title);
  }

  create(): void {
    useHdCamera(this);
    const cx = GAME_WIDTH / 2;
    const text = (y: number, value: string, size: number, color: string, bold = false) =>
      this.add
        .text(cx, y, value, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' })
        .setOrigin(0.5);

    text(120, GAME_TITLE, 40, COLORS.accent, true);
    text(200, 'Enter / Space 또는 아래 버튼으로 시작', 20, COLORS.text);
    text(232, '이동: 방향키 / WASD    일시정지: ESC', 15, COLORS.muted);
    text(256, '대쉬: Shift (방향키와 함께)    궁극기: Space', 15, COLORS.muted);

    const best = loadLocalBest();
    text(
      310,
      best ? `내 최고 기록 ${best.score}점  (처치 ${best.kills} · ${formatClock(best.survivalMs)})` : '아직 기록이 없습니다',
      18,
      best ? COLORS.accent : COLORS.muted,
    );

    // Guard so Enter, Space, the shop and the start button cannot start two scenes.
    const kb = this.input.keyboard!;
    let started = false;

    text(344, `보유 코인 ● ${loadCoinBank()}`, 16, COLORS.accent);
    // shop: mouse only (keyboard keeps Enter / Space = start)
    const shopBox = this.add.rectangle(cx, 400, 160, 44, 0x1a2340, 0.95).setStrokeStyle(2, 0xffd54f, 0.9).setInteractive({ useHandCursor: true });
    text(400, '상점', 20, COLORS.accent, true);
    shopBox.on('pointerdown', () => {
      if (started) return;
      started = true;
      this.scene.start(SceneKeys.Shop);
    });

    const start = () => {
      if (started) return;
      started = true;
      this.scene.start(SceneKeys.Game);
    };
    // big START ADVENTURE button under the shop: click to play (Enter / Space still work)
    const START_BUTTON = { y: 490, w: 320, h: 72 } as const;
    const startBox = this.add
      .rectangle(cx, START_BUTTON.y, START_BUTTON.w, START_BUTTON.h, 0xffd54f, 1)
      .setStrokeStyle(3, 0xffffff, 0.9)
      .setInteractive({ useHandCursor: true });
    const startLabel = this.add
      .text(cx, START_BUTTON.y, 'START ADVENTURE', { fontFamily: FONT_FAMILY, fontSize: '30px', color: '#0b1020', fontStyle: 'bold' })
      .setOrigin(0.5);
    startBox.on('pointerover', () => startBox.setFillStyle(0xffe082, 1));
    startBox.on('pointerout', () => startBox.setFillStyle(0xffd54f, 1));
    startBox.on('pointerdown', start);
    // gentle pulse so the button reads as the main action
    this.tweens.add({ targets: [startBox, startLabel], scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    kb.once('keydown-ENTER', start);
    kb.once('keydown-SPACE', start);
  }
}
