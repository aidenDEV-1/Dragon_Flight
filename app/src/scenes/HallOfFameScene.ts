import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { addHover, type Hover } from './hover';
import { FONT_FAMILY, GAME_WIDTH, HOF_FONT_FAMILY, HOF_FONT_TEXT } from '../config/constants';
import { SceneKeys, TextureKeys } from '../config/keys';
import { RENDER_SCALE } from '../logic/artScale';
import { formatClock } from '../logic/format';
import { type CounterKey, loadHallOfFame } from '../logic/hallOfFame';

export type HofTab = 'rank' | 'records';

/** world coords on the fitted 432px sheet (design-assets/dragon-hall-of-fame*-background.png x 0.45933 + 143.9) */
export const HOF_LAYOUT = {
  titleY: 97,
  rankRowsY: [242, 307, 372, 434, 492, 550, 608],
  recordRowsY: [239, 307, 374, 442, 511, 579],
  midLeftX: 260, // text start inside the middle box (x 250..459)
  midRightX: 452, // right edge for the small second line in rank rows
  valueX: 505, // centre of the right box (x 466..543)
  tabY: 676, // under the last row on both sheets (the 7th rank row ends at y 630)
  tabX: { rank: 290, records: 430 } as Record<HofTab, number>, // apart enough for the hover arrows
  tabW: 90,
  tabH: 30,
  backY: 722,
} as const;

/** record rows top to bottom (the sheet's icons): label from the design, value source */
export const HOF_RECORD_ROWS: { label: string; key: CounterKey | 'shopBuys' }[] = [
  { label: '제일 많이 맞은 사람', key: 'hits' },
  { label: '체력 아이템 제일 많이 먹은 사람', key: 'heals' },
  { label: '아이템 제일 많이 쓴 사람', key: 'items' },
  { label: '게임 한 판 궁극기 최다 사용', key: 'ults' },
  { label: '최다 대시 사용', key: 'dashes' },
  { label: '최다 상점 사용', key: 'shopBuys' },
];

const GOLD = '#f3d38b';
const DIM = '#9aa3c0';
const pad2 = (n: number) => String(n).padStart(2, '0');

export class HallOfFameScene extends Phaser.Scene {
  tab: HofTab = 'rank';
  private bg!: Phaser.GameObjects.Image;
  private pages = {} as Record<HofTab, Phaser.GameObjects.Container>;
  private tabs = {} as Record<HofTab, { box: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }>;
  hovers = {} as Record<HofTab | 'back', Hover>;

  constructor() {
    super(SceneKeys.HallOfFame);
  }

  create(data?: { tab?: HofTab }): void {
    useHdCamera(this);
    this.hovers = {} as Record<HofTab | 'back', Hover>; // the last visit's objects are destroyed
    const hof = loadHallOfFame();
    const L = HOF_LAYOUT;
    const text = (x: number, y: number, value: string, size: number, color: string, bold = false) =>
      this.add.text(x, y, value, {
        fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal',
        stroke: '#1a0608', strokeThickness: 3,
      }).setOrigin(0.5);

    this.bg = this.add.image(0, 0, TextureKeys.ScreenHofRank).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(-1);
    text(GAME_WIDTH / 2, L.titleY, HOF_FONT_TEXT, 28, GOLD, true).setFontFamily(HOF_FONT_FAMILY).setFontStyle('800');

    // rank page: 7 rows, empty ones show a dash
    const rank = this.add.container();
    L.rankRowsY.forEach((y, i) => {
      const r = hof.ranks[i];
      if (!r) {
        rank.add(text(L.midLeftX, y, '—', 16, DIM).setOrigin(0, 0.5));
        return;
      }
      const d = new Date(r.atMs);
      rank.add([
        text(L.midLeftX, y, `${r.score}점`, 17, GOLD, true).setOrigin(0, 0.5),
        text(L.midRightX, y, `처치 ${r.kills} · ${formatClock(r.survivalMs)}`, 12, '#c9d1e8').setOrigin(1, 0.5),
        text(L.valueX, y, `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`, 13, r.cleared ? GOLD : '#c9d1e8', r.cleared),
      ]);
    });

    // records page: label in the middle box, value in the right box
    const records = this.add.container();
    HOF_RECORD_ROWS.forEach((row, i) => {
      const y = L.recordRowsY[i];
      const v = row.key === 'shopBuys' ? hof.shopBuys : hof.best[row.key];
      records.add([
        text(L.midLeftX, y, row.label, 13, '#e8ecf8').setOrigin(0, 0.5),
        text(L.valueX, y, v > 0 ? `${v}회` : '—', 16, v > 0 ? GOLD : DIM, true),
      ]);
    });
    this.pages = { rank, records };

    for (const t of ['rank', 'records'] as const) {
      const box = this.add.rectangle(L.tabX[t], L.tabY, L.tabW, L.tabH, 0x3a0d14, 0.95)
        .setStrokeStyle(2, 0xd4a640, 1)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.showTab(t));
      const label = text(L.tabX[t], L.tabY, t === 'rank' ? '순위' : '기록', 16, GOLD, true);
      this.tabs[t] = { box, label };
      this.hovers[t] = addHover(this, box, { x: L.tabX[t], y: L.tabY, w: L.tabW, h: L.tabH }, { grow: [box, label], shineBox: true, arrowGap: 8 });
    }

    const back = text(GAME_WIDTH / 2, L.backY, '← 돌아가기 (ESC)', 15, '#e8ecf8')
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.scene.start(SceneKeys.Title));
    this.hovers.back = addHover(this, back, { x: GAME_WIDTH / 2, y: L.backY, w: back.width + 16, h: back.height + 6 }, { grow: [back] });
    this.input.keyboard!.once('keydown-ESC', () => this.scene.start(SceneKeys.Title));

    this.showTab(data?.tab ?? 'rank');
  }

  /** swaps the background sheet and the text page; the active tab is filled gold */
  showTab(tab: HofTab): void {
    this.tab = tab;
    this.bg.setTexture(tab === 'rank' ? TextureKeys.ScreenHofRank : TextureKeys.ScreenHofRecords);
    for (const t of ['rank', 'records'] as const) {
      const on = t === tab;
      this.pages[t].setVisible(on);
      this.tabs[t].box.setFillStyle(on ? 0xd4a640 : 0x3a0d14, 0.95);
      this.tabs[t].label.setColor(on ? '#2a0a0e' : GOLD).setStroke(on ? '#d4a640' : '#1a0608', on ? 0 : 3);
    }
  }
}
