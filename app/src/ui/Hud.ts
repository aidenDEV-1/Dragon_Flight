import Phaser from 'phaser';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { formatClock } from '../logic/format';
import { PLAYER_MAX_HP } from '../logic/playerHealth';
import type { RunState } from '../logic/runState';
import { MAX_POWER_LEVEL } from '../logic/weapon';

const HUD_DEPTH = 100;
const FLASH_BASE_Y = GAME_HEIGHT * 0.35;

export class Hud {
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly killsText: Phaser.GameObjects.Text;
  private readonly powerText: Phaser.GameObjects.Text;
  private readonly flashText: Phaser.GameObjects.Text;
  private flashTween?: Phaser.Tweens.Tween;

  constructor(private readonly scene: Phaser.Scene) {
    const make = (x: number, y: number, size: string, color: string, bold = false) =>
      scene.add
        .text(x, y, '', { fontFamily: FONT_FAMILY, fontSize: size, color, fontStyle: bold ? 'bold' : 'normal' })
        .setDepth(HUD_DEPTH)
        .setScrollFactor(0)
        .setShadow(1, 1, '#000', 2);

    this.hpText = make(12, 10, '20px', COLORS.danger);
    this.timeText = make(GAME_WIDTH / 2, 10, '22px', COLORS.text, true).setOrigin(0.5, 0);
    this.killsText = make(GAME_WIDTH - 12, 10, '18px', COLORS.text).setOrigin(1, 0);
    this.powerText = make(GAME_WIDTH - 12, 34, '16px', COLORS.accent).setOrigin(1, 0);
    this.flashText = make(GAME_WIDTH / 2, FLASH_BASE_Y, '28px', COLORS.accent, true).setOrigin(0.5).setAlpha(0);
  }

  update(run: RunState): void {
    const hp = Math.max(0, run.health.hp);
    // setText re-renders a canvas texture, so only call it when the string actually changes
    setIfChanged(this.hpText, '♥'.repeat(hp) + '♡'.repeat(Math.max(0, PLAYER_MAX_HP - hp)));
    setIfChanged(this.timeText, formatClock(run.elapsedMs, true));
    setIfChanged(this.killsText, `처치 ${run.kills}`);
    const lv = run.powerLevel >= MAX_POWER_LEVEL ? 'Lv MAX' : `Lv ${run.powerLevel}`;
    setIfChanged(this.powerText, run.elapsedMs < run.rapidFireUntilMs ? `${lv} ⚡` : lv);
  }

  flash(message: string): void {
    this.flashTween?.stop();
    this.flashText.setText(message).setAlpha(1).setY(FLASH_BASE_Y);
    this.flashTween = this.scene.tweens.add({
      targets: this.flashText,
      alpha: 0,
      y: FLASH_BASE_Y - 30,
      duration: 900,
      ease: 'Cubic.easeOut',
    });
  }
}

function setIfChanged(text: Phaser.GameObjects.Text, value: string): void {
  if (text.text !== value) text.setText(value);
}
