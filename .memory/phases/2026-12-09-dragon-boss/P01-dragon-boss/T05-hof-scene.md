# Task: T05 명예의 전당 화면(순위·기록 탭)

## Status: pending

## Goal
새 `HallOfFame` 장면이 T03의 배경(세로 맞춤) 위에 T04 기록을 보여 준다.
- [순위] 탭: 1~7위 칸에 점수·처치·시간·날짜
- [기록] 탭: 6항목 칸에 항목 이름과 값

7위 줄 아래의 [순위] [기록] 버튼을 마우스로 클릭해 전환한다. ESC나 "돌아가기"를 누르면 시작 화면으로 돌아간다. 시작 화면 입구 연결은 T06에서 한다. 이 Task에서는 장면만 만들고 e2e로 직접 연다.

## Decision Summary
- 결정 [D05](../../../decisions/2026-12-09-dragon-boss.md)(세로 맞춤), [D06](../../../decisions/2026-12-09-dragon-boss.md)(이 브라우저 기록, 탭 2개, 클릭 전환).
- 좌표는 T03의 변환식 `월드 = (원본x·0.45933 + 143.9, 원본y·0.45933)`과 원본 칸 측정값(아래)으로 정했다.
- 항목 이름은 사용자 디자인(`design-assets/dragon-hall-of-fame.png`)의 문구를 그대로 쓴다.

## Implementation

### I01. 키와 불러오기

- Related Files:
  - `app/src/config/keys.ts` :: `SceneKeys.HallOfFame`, `TextureKeys.ScreenHofRank`, `TextureKeys.ScreenHofRecords` — modify
  - `app/src/scenes/BootScene.ts` :: `preload` — modify
  - `app/src/main.ts` :: `scene` 배열 — modify

#### Details
- `SceneKeys`에 `HallOfFame: 'HallOfFame',`(Shop 다음). `TextureKeys`에 `ScreenHofRank: 'screen-hof-rank',`, `ScreenHofRecords: 'screen-hof-records',`.
- BootScene `preload` 끝:
  ```ts
  const screens = 'assets/screens/';
  this.load.image(TextureKeys.ScreenHofRank, `${screens}hof-rank.jpg`);
  this.load.image(TextureKeys.ScreenHofRecords, `${screens}hof-records.jpg`);
  ```
  (T06이 같은 블록에 title·shop 두 줄을 더한다.)
- main.ts: `import { HallOfFameScene } from './scenes/HallOfFameScene';`, 배열을 `[BootScene, TitleScene, ShopScene, HallOfFameScene, GameScene, PauseScene, GameOverScene]`로.

### I02. `HallOfFameScene`

- Related Files:
  - `app/src/scenes/HallOfFameScene.ts` :: `HallOfFameScene`, `HOF_LAYOUT`, `HOF_RECORD_ROWS`, `HofTab` — new
  - `app/src/logic/hallOfFame.ts` :: `loadHallOfFame`, `HofRank`, `CounterKey` — read-only(T04)
  - `app/src/logic/format.ts` :: `formatClock` — read-only
  - `app/src/scenes/hdCamera.ts` :: `useHdCamera` — read-only

#### Details
- 원본 측정(941×1672, 칸 안쪽 어두운 영역):
  - 순위 7줄 가운데 칸 y: 481–572, 622–714, 765–856, 906–983, 1031–1109, 1158–1235, 1284–1363. 가운데 칸 x 232–687, 오른쪽 칸 x 702–869. 제목 칸 중심 (470, 210).
  - 기록 6줄 y: 475–566, 622–713, 769–861, 916–1008, 1065–1158, 1214–1306. 가운데 칸 x 239–687, 오른쪽 칸 x 701–869. 제목 글자 중심 (470, 215).
- 코드:
  ```ts
  import Phaser from 'phaser';
  import { useHdCamera } from './hdCamera';
  import { FONT_FAMILY, GAME_WIDTH } from '../config/constants';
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
    tabY: 652, // under the 7th row (it ends at y 626)
    tabX: { rank: 310, records: 410 } as Record<HofTab, number>,
    tabW: 90,
    tabH: 30,
    backY: 700,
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

    constructor() {
      super(SceneKeys.HallOfFame);
    }

    create(data?: { tab?: HofTab }): void {
      useHdCamera(this);
      const hof = loadHallOfFame();
      const L = HOF_LAYOUT;
      const text = (x: number, y: number, value: string, size: number, color: string, bold = false) =>
        this.add.text(x, y, value, {
          fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal',
          stroke: '#1a0608', strokeThickness: 3,
        }).setOrigin(0.5);

      this.bg = this.add.image(0, 0, TextureKeys.ScreenHofRank).setOrigin(0).setScale(1 / RENDER_SCALE).setDepth(-1);
      text(GAME_WIDTH / 2, L.titleY, '명예의 전당', 28, GOLD, true);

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
      }

      text(GAME_WIDTH / 2, L.backY, '← 돌아가기 (ESC)', 15, '#e8ecf8')
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.scene.start(SceneKeys.Title));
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
  ```
  - 기록 칸 글자가 가운데 칸(폭 ≈ 200px)을 넘으면 13px → 12px로 줄인다(가장 긴 "체력 아이템 제일 많이 먹은 사람"으로 육안 확인).
  - `formatClock(ms)`는 "03:07" 형태(시작 화면 최고 기록과 같은 함수).

### I03. e2e

- Related Files:
  - `app/e2e/hof.mjs` — modify(T04에서 만든 스위트에 이어 붙임, `t.finish()` 앞)

#### Details
```js
// hall of fame screen: rank tab first, click the 기록 tab, ESC back to the title
await t.page.evaluate(() => window.__SKY_GAME__.scene.start('HallOfFame'));
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('HallOfFame'));
await t.sleep(200);
const h1 = await t.page.evaluate(() => { const s = window.__SKY_GAME__.scene.getScene('HallOfFame'); return { tab: s.tab, bg: s.bg.texture.key, texts: s.children.list.filter((o) => o.type === 'Text').map((o) => o.text) }; });
await t.page.screenshot({ path: `${OUT}/hof-rank.png` });
t.check('hall of fame opens on the rank tab with the saved run', h1.tab === 'rank' && h1.bg === 'screen-hof-rank' && h1.texts.includes('명예의 전당') && h1.texts.some((x) => x.endsWith('점')), h1);
await t.page.mouse.click(410, 652); // 기록 tab
await t.sleep(150);
const h2 = await t.page.evaluate(() => { const s = window.__SKY_GAME__.scene.getScene('HallOfFame'); return { tab: s.tab, bg: s.bg.texture.key, ultRow: s.pages.records.list.map((o) => o.text) }; });
await t.page.screenshot({ path: `${OUT}/hof-records.png` });
t.check('clicking 기록 shows the record sheet (ult best 1회)', h2.tab === 'records' && h2.bg === 'screen-hof-records' && h2.ultRow.includes('1회'), h2);
await t.page.keyboard.press('Escape');
await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Title'));
t.check('ESC returns to the title', true, '');
```
- 맨 위 import를 `import { open, OUT } from './lib.mjs';`로.
- T04 부분이 끝난 뒤 장면이 GameOver에 있으므로 `scene.start('HallOfFame')`는 게임 인스턴스의 장면 관리자로 연다(위 코드 그대로).

## Acceptance Criteria
- [ ] 명예의 전당이 세로 맞춤 배경(가운데 432px)으로 보이고, 순위 1~7 칸에 점수(굵게)·처치·시간·날짜가 칸 안에 들어간다. 기록이 없는 순위는 "—".
- [ ] 7위 줄 아래 [순위] [기록] 버튼을 클릭하면 배경과 내용이 바뀌고, 선택된 탭은 금색으로 채워진다.
- [ ] [기록] 탭은 6줄에 디자인 문구와 "N회"(없으면 "—")가 보인다.
- [ ] ESC 또는 "← 돌아가기"를 누르면 시작 화면으로 간다.

## Validation
- `cd app && npm test && npm run build` — 통과
- `cd app && node e2e/run-all.mjs` — 전부 통과(hof 스위트의 새 체크 3개 포함)
- 육안: `app/e2e/out/hof-rank.png`, `hof-records.png`를 `open`으로 띄워 글자가 칸 밖으로 넘치지 않는지 확인하고 사용자에게 보여 준다.

## Commit Message
```text
feat(hof): hall of fame screen with rank and record tabs

Plan: 2026-12-09-dragon-boss
Phase: P01-dragon-boss
Task: T05-hof-scene

- HallOfFame scene on the fitted hall of fame sheets: top 7 runs, and the six
  record rows with the design's labels
- 순위 / 기록 tabs under the 7th row switch by mouse click; ESC goes back to the title
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
