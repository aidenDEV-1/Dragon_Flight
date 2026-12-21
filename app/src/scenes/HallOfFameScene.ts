import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { addHover, type Hover } from './hover';
import { FONT_FAMILY, GAME_WIDTH, HOF_FONT_FAMILY, HOF_FONT_TEXT } from '../config/constants';
import { SceneKeys, TextureKeys } from '../config/keys';
import { RENDER_SCALE } from '../logic/artScale';
import { formatClock } from '../logic/format';
import { type CounterKey, loadHallOfFame } from '../logic/hallOfFame';
import type { LeaderboardResponse } from '@shared/types';
import { fetchLeaderboard, RANKING_ROWS, shortName } from '../logic/rankingApi';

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
  meY: 645, // '내 순위' line between the 7th row (ends 630) and the tabs (top 661)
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

export class HallOfFameScene extends Phaser.Scene {
  tab: HofTab = 'rank';
  private bg!: Phaser.GameObjects.Image;
  private pages = {} as Record<HofTab, Phaser.GameObjects.Container>;
  private tabs = {} as Record<HofTab, { box: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }>;
  hovers = {} as Record<HofTab | 'back', Hover>;
  /** e2e: the company ranking request */
  rankState: 'loading' | 'ready' | 'error' = 'loading';
  private visit = 0;
  private textStyle!: (x: number, y: number, value: string, size: number, color: string, bold?: boolean) => Phaser.GameObjects.Text;

  constructor() {
    super(SceneKeys.HallOfFame);
  }

  create(data?: { tab?: HofTab }): void {
    useHdCamera(this);
    this.rankState = 'loading';
    const visit = ++this.visit;
    this.hovers = {} as Record<HofTab | 'back', Hover>; // the last visit's objects are destroyed
    const hof = loadHallOfFame();
    const L = HOF_LAYOUT;
    const text = (x: number, y: number, value: string, size: number, color: string, bold = false) =>
      this.add.text(x, y, value, {
        fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal',
        stroke: '#1a0608', strokeThickness: 3,
      }).setOrigin(0.5);
    this.textStyle = text;

    this.bg = this.add.image(0, 0, TextureKeys.ScreenHofRank).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(-1);
    text(GAME_WIDTH / 2, L.titleY, HOF_FONT_TEXT, 28, GOLD, true).setFontFamily(HOF_FONT_FAMILY).setFontStyle('800');

    // rank page: the company top 7 from the API (filled when it answers)
    const rank = this.add.container();
    rank.add(text(L.midLeftX, L.rankRowsY[0], '불러오는 중…', 15, DIM).setOrigin(0, 0.5));
    void fetchLeaderboard().then((board) => {
      if (visit !== this.visit || !rank.scene) return; // left the screen (or came back: a newer visit owns it)
      this.fillRanking(rank, board);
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

  /** 7 rows: "rank  name" in the middle box, the score in the right box; my row highlighted; '내 순위' under them */
  private fillRanking(rank: Phaser.GameObjects.Container, board: LeaderboardResponse | null): void {
    const L = HOF_LAYOUT;
    const text = this.textStyle;
    rank.removeAll(true);
    if (!board) {
      this.rankState = 'error';
      rank.add(text(L.midLeftX, L.rankRowsY[0], '랭킹을 불러올 수 없습니다', 15, DIM).setOrigin(0, 0.5));
      return;
    }
    this.rankState = 'ready';
    const ME = '#8fe3ff';
    L.rankRowsY.slice(0, RANKING_ROWS).forEach((y, i) => {
      const e = board.top[i];
      if (!e) {
        rank.add(text(L.midLeftX, y, '—', 16, DIM).setOrigin(0, 0.5));
        return;
      }
      const mine = board.me !== null && board.me.rank === e.rank && board.me.name === e.name;
      rank.add([
        text(L.midLeftX, y, `${e.rank}  ${shortName(e.name)}`, 17, mine ? ME : GOLD, true).setOrigin(0, 0.5),
        text(L.midRightX, y, formatClock(e.survivalMs), 12, '#c9d1e8').setOrigin(1, 0.5),
        text(L.valueX, y, `${e.score}`, 13, mine ? ME : GOLD, true),
      ]);
    });
    const me = board.me;
    rank.add(text(GAME_WIDTH / 2, L.meY, me ? `내 순위 ${me.rank}위 · ${me.score}점` : '아직 내 기록이 없습니다', 13, me ? ME : DIM, me !== null));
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
