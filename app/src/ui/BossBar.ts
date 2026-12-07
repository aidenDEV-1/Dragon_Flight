import Phaser from 'phaser';
import { COLORS, FONT_FAMILY, GAME_WIDTH } from '../config/constants';
import type { BossHealth, BossPhase } from '../logic/boss';

export const BOSS_BAR = { x: 8, y: 6, w: GAME_WIDTH - 16, h: 14, hudOffset: 40, trailDropPerSec: 0.5 } as const;

const DEPTH = 100;
const PHASE_COLORS: Record<BossPhase, number> = { P1: 0xffa726, P2: 0xff7043, FINAL: 0xff1744 };
const PHASE_LABELS: Record<BossPhase, string> = { P1: 'PHASE 1', P2: 'PHASE 2', FINAL: 'FINAL' };

/** Full-width boss HP bar at the very top, with phase ticks (60% / 25%) and a white damage trail. */
export class BossBar {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private name = '';
  private trail = 1;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(DEPTH).setScrollFactor(0).setVisible(false);
    this.label = scene.add
      .text(12, BOSS_BAR.y + BOSS_BAR.h + 2, '', { fontFamily: FONT_FAMILY, fontSize: '13px', color: COLORS.text, fontStyle: 'bold' })
      .setDepth(DEPTH)
      .setScrollFactor(0)
      .setShadow(1, 1, '#000', 2)
      .setVisible(false);
  }

  show(name: string): void {
    this.name = name;
    this.trail = 1;
    this.label.setText('').setVisible(true);
    this.g.setVisible(true);
  }

  hide(): void {
    this.g.clear().setVisible(false);
    this.label.setVisible(false);
  }

  update(health: BossHealth, dtMs: number): void {
    const { x, y, w, h } = BOSS_BAR;
    const ratio = health.maxHp > 0 ? Math.max(0, health.hp / health.maxHp) : 0;
    // the white trail drains toward the real HP so each hit's chunk stays visible briefly
    this.trail = Math.max(ratio, this.trail - (BOSS_BAR.trailDropPerSec * dtMs) / 1000);

    this.g.clear();
    this.g.fillStyle(0x263238, 0.9).fillRect(x, y, w, h);
    this.g.fillStyle(0xffffff, 0.6).fillRect(x, y, w * this.trail, h);
    this.g.fillStyle(PHASE_COLORS[health.phase]).fillRect(x, y, w * ratio, h);
    this.g.fillStyle(0xffffff, 0.9);
    this.g.fillRect(x + w * 0.6 - 1, y, 2, h);
    this.g.fillRect(x + w * 0.25 - 1, y, 2, h);
    this.g.lineStyle(1, 0xffffff, 0.5).strokeRect(x, y, w, h);

    const text = `${this.name}  ${PHASE_LABELS[health.phase]}`;
    if (this.label.text !== text) this.label.setText(text);
  }
}
