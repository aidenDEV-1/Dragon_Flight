import Phaser from 'phaser';
import type { LeaderboardEntry, LeaderboardResponse } from '@shared/types';
import { COLORS, FONT_FAMILY } from '../config/constants';
import { formatClock } from '../logic/format';

const ROW_HEIGHT = 24;
const NAME_MAX_CHARS = 8;
const DIVIDER_COLOR = 0x455a64;

function shortName(name: string): string {
  const chars = Array.from(name);
  return chars.length > NAME_MAX_CHARS ? `${chars.slice(0, NAME_MAX_CHARS).join('')}…` : name;
}

/** Top 10 table + "my rank" line. (x, y) is the top-left corner. */
export class LeaderboardView {
  private readonly container: Phaser.GameObjects.Container;

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly width: number,
  ) {
    this.container = scene.add.container(x, y);
  }

  showLoading(): void {
    this.showMessage('랭킹 불러오는 중…', COLORS.muted);
  }

  showError(message: string): void {
    this.showMessage(message, COLORS.danger);
  }

  render(data: LeaderboardResponse): void {
    this.container.removeAll(true);
    let y = 0;
    this.addRow(y, ['순위', '이름', '점수', '처치', '생존'], COLORS.muted);
    y += ROW_HEIGHT + 4;

    if (data.top.length === 0) {
      this.addText(0, y, '아직 기록이 없습니다. 첫 기록의 주인공이 되어보세요!', COLORS.text, 0);
      y += ROW_HEIGHT;
    }
    for (const entry of data.top) {
      this.addRow(y, this.cells(entry), entry.rank <= 3 ? COLORS.accent : COLORS.text);
      y += ROW_HEIGHT;
    }

    y += 8;
    this.container.add(this.scene.add.rectangle(0, y, this.width, 1, DIVIDER_COLOR).setOrigin(0));
    y += 10;

    const me = data.me;
    const mine = me
      ? `내 순위 #${me.rank}   ${me.score}점   처치 ${me.kills}   ${formatClock(me.survivalMs)}`
      : '내 기록 없음';
    this.addText(0, y, mine, COLORS.accent, 0);
  }

  destroy(): void {
    this.container.destroy(true);
  }

  private cells(entry: LeaderboardEntry): string[] {
    return [`${entry.rank}`, shortName(entry.name), `${entry.score}`, `${entry.kills}`, formatClock(entry.survivalMs)];
  }

  private addRow(y: number, [rank, name, score, kills, time]: string[], color: string): void {
    this.addText(0, y, rank, color, 0);
    this.addText(36, y, name, color, 0);
    this.addText(this.width - 150, y, score, color, 1);
    this.addText(this.width - 80, y, kills, color, 1);
    this.addText(this.width, y, time, color, 1);
  }

  private addText(x: number, y: number, value: string, color: string, originX: number): void {
    this.container.add(
      this.scene.add.text(x, y, value, { fontFamily: FONT_FAMILY, fontSize: '16px', color }).setOrigin(originX, 0),
    );
  }

  private showMessage(message: string, color: string): void {
    this.container.removeAll(true);
    this.addText(this.width / 2, 0, message, color, 0.5);
  }
}
