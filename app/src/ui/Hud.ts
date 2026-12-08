import Phaser from 'phaser';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { formatClock } from '../logic/format';
import { dashCooldownRatio } from '../logic/dash';
import { PLAYER_MAX_HP } from '../logic/playerHealth';
import type { RunState } from '../logic/runState';
import { MAX_POWER_LEVEL } from '../logic/weapon';

const HUD_DEPTH = 100;
const FLASH_BASE_Y = GAME_HEIGHT * 0.35;
const ULT_BAR_W = 300;
/** centered on the (576px) field */
const ULT_BAR_X = (GAME_WIDTH - ULT_BAR_W) / 2;
const ULT_BAR_H = 10;
const ULT_BAR_Y = GAME_HEIGHT - 22;
const DASH_BAR_X = ULT_BAR_X;
const DASH_BAR_Y = ULT_BAR_Y - 12;
const DASH_BAR_W = 80;
const DASH_BAR_H = 5;

export class Hud {
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly killsText: Phaser.GameObjects.Text;
  private readonly powerText: Phaser.GameObjects.Text;
  private readonly coinText: Phaser.GameObjects.Text;
  private readonly shopShieldText: Phaser.GameObjects.Text;
  private readonly flashText: Phaser.GameObjects.Text;
  private flashTween?: Phaser.Tweens.Tween;
  private readonly ultBar: Phaser.GameObjects.Graphics;
  private readonly ultReady: Phaser.GameObjects.Text;
  private readonly ultChargeText: Phaser.GameObjects.Text;
  private readonly bannerText: Phaser.GameObjects.Text;
  private bannerUntilMs = -Infinity;
  private lastUltPct = -1;
  private readonly dashBar: Phaser.GameObjects.Graphics;
  /** cooldown ratio quantized to 1/20 steps; -1 forces the first draw */
  private lastDashStep = -1;
  /** top HUD texts and their original y, shifted down while the boss bar is shown */
  private readonly topTexts: Array<{ text: Phaser.GameObjects.Text; baseY: number }>;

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
    this.coinText = make(GAME_WIDTH - 12, 56, '16px', COLORS.accent).setOrigin(1, 0);
    // shop shield held for this run: under the hearts
    this.shopShieldText = make(12, 36, '14px', '#4fc3f7', true).setText('Q 쉴드').setVisible(false);
    this.topTexts = [this.hpText, this.timeText, this.killsText, this.powerText, this.coinText, this.shopShieldText].map((text) => ({ text, baseY: text.y }));
    this.flashText = make(GAME_WIDTH / 2, FLASH_BASE_Y, '28px', COLORS.accent, true).setOrigin(0.5).setAlpha(0);

    make(ULT_BAR_X - 8, ULT_BAR_Y - 4, '14px', COLORS.muted).setOrigin(1, 0).setText('ULT');
    this.ultBar = scene.add.graphics().setDepth(HUD_DEPTH).setScrollFactor(0);
    make(DASH_BAR_X - 8, DASH_BAR_Y - 4, '12px', COLORS.muted).setOrigin(1, 0).setText('DASH');
    this.dashBar = scene.add.graphics().setDepth(HUD_DEPTH).setScrollFactor(0);
    this.ultReady = make(ULT_BAR_X + ULT_BAR_W + 8, ULT_BAR_Y - 5, '14px', COLORS.accent, true).setText('SPACE!').setVisible(false);
    // stored ULT charges: right above the end of the ultimate bar (the dash bar only covers its left 80px)
    this.ultChargeText = make(ULT_BAR_X + ULT_BAR_W, ULT_BAR_Y - 18, '13px', COLORS.ultCharge, true).setOrigin(1, 0).setVisible(false);
    // evolution notice: top of the play field, faint and short so it never hides threats
    this.bannerText = make(GAME_WIDTH / 2, 110, '15px', COLORS.ultCharge, true).setOrigin(0.5, 0).setVisible(false);
  }

  update(run: RunState): void {
    const hp = Math.max(0, run.health.hp);
    // setText re-renders a canvas texture, so only call it when the string actually changes
    setIfChanged(this.hpText, '♥'.repeat(hp) + '♡'.repeat(Math.max(0, PLAYER_MAX_HP - hp)));
    setIfChanged(this.timeText, formatClock(run.elapsedMs, true));
    setIfChanged(this.killsText, `처치 ${run.kills}`);
    setIfChanged(this.coinText, `● ${run.coins}`);
    const lv = run.powerLevel >= MAX_POWER_LEVEL ? 'Lv MAX' : `Lv ${run.powerLevel}`;
    setIfChanged(this.powerText, run.elapsedMs < run.rapidFireUntilMs ? `${lv} ⚡` : lv);
    this.shopShieldText.setVisible(run.shopShield > 0);
    if (run.shopShield > 0) this.shopShieldText.setAlpha(run.health.shield ? 0.4 : 1); // dim while a shield is already on
    this.updateUlt(run);
    this.updateDash(run);
    const showBanner = run.elapsedMs < this.bannerUntilMs;
    this.bannerText.setVisible(showBanner);
    if (showBanner) this.bannerText.setAlpha(Math.floor(run.elapsedMs / 250) % 2 ? 0.35 : 0.75);
  }

  /** Blinks a short notice for 1.5s of game time. */
  banner(message: string, nowMs: number): void {
    this.bannerText.setText(message).setVisible(true);
    this.bannerUntilMs = nowMs + 1500;
  }

  setTopOffset(offsetPx: number): void {
    for (const { text, baseY } of this.topTexts) text.setY(baseY + offsetPx);
  }

  private updateUlt(run: RunState): void {
    const pct = Math.floor(run.ultGauge);
    if (pct !== this.lastUltPct) {
      this.lastUltPct = pct;
      // redraw only when the visible percentage changes
      this.ultBar.clear();
      this.ultBar.fillStyle(0x263238, 0.9).fillRect(ULT_BAR_X, ULT_BAR_Y, ULT_BAR_W, ULT_BAR_H);
      this.ultBar.fillStyle(pct >= 100 ? 0xffd54f : 0xffb300).fillRect(ULT_BAR_X, ULT_BAR_Y, (ULT_BAR_W * pct) / 100, ULT_BAR_H);
      this.ultBar.lineStyle(1, 0xffffff, 0.4).strokeRect(ULT_BAR_X, ULT_BAR_Y, ULT_BAR_W, ULT_BAR_H);
    }
    const charges = run.ultCharges;
    this.ultChargeText.setVisible(charges > 0);
    if (charges > 0) setIfChanged(this.ultChargeText, `ULT ×${charges}`);
    const ready = pct >= 100 || charges > 0;
    this.ultReady.setVisible(ready);
    if (ready) this.ultReady.setAlpha(Math.floor(run.elapsedMs / 250) % 2 ? 0.4 : 1);
  }

  private updateDash(run: RunState): void {
    const step = Math.floor(dashCooldownRatio(run.dash, run.elapsedMs) * 20);
    if (step === this.lastDashStep) return;
    this.lastDashStep = step;
    const ready = step >= 20;
    this.dashBar.clear();
    this.dashBar.fillStyle(0x263238, 0.9).fillRect(DASH_BAR_X, DASH_BAR_Y, DASH_BAR_W, DASH_BAR_H);
    this.dashBar.fillStyle(ready ? 0x80deea : 0x546e7a).fillRect(DASH_BAR_X, DASH_BAR_Y, (DASH_BAR_W * step) / 20, DASH_BAR_H);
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
