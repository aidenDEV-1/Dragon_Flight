# Task: T02 게임오버 점수 전송 + 명예의 전당 사내 순위

## Status: done

## Goal
- **게임오버**: 판이 끝나면 게임오버 화면이 점수를 서버로 한 번 보낸다. 성공하면 "사내 순위 N위"를 보여 준다.
- **명예의 전당 '순위' 탭**: 이 브라우저의 상위 7판 대신 사내 상위 7명(Entra 실명, 점수)과 맨 아래 '내 순위'를 보여 준다.
- **API가 없을 때**: 로컬 `npm run dev`이거나 오류가 나면 게임은 그대로 되고, '순위' 탭에 "랭킹을 불러올 수 없습니다"가 나온다.

## Decision Summary
- D04: 탭은 2개(순위 | 기록)를 유지한다. '순위' = 사내 상위 7명 + 내 순위다. '기록' 탭, 코인, 브라우저 최고 기록(`recordLocalBest`), `recordRun`(localStorage `skyadventure.hof`)은 그대로 둔다.
- T01의 `submitRun`, `fetchLeaderboard`, `shortName`, `RANKING_ROWS`(`app/src/logic/rankingApi.ts`)를 쓴다.

## Implementation

### I01. 게임오버: 점수 전송

- Related Files:
  - `app/src/scenes/GameOverScene.ts` :: `GameOverScene.create` — modify
  - `app/src/logic/rankingApi.ts` :: `submitRun` — read-only (T01)

#### Details
- import 추가: `import { submitRun } from '../logic/rankingApi';`
- 필드 추가(e2e가 읽음): `rankText!: Phaser.GameObjects.Text;`
- `create()`에서 코인 줄(`text(250, \`코인 +${coins} ...\`)`) **다음**에 넣는다:
  ```ts
  // company ranking (Azure): sent once per game-over screen; nothing shows when there is no API (local dev)
  this.rankText = text(285, '', 17, COLORS.muted);
  const rankText = this.rankText;
  void submitRun({ kills: Math.round(kills), survivalMs: Math.round(survivalMs), bossScore: Math.round(bossScore) }).then((res) => {
    if (!res || !rankText.scene) return; // failed, or the scene already left (the text was destroyed)
    rankText.setText(`사내 순위 ${res.rank}위${res.isNewBest ? '  (내 최고 기록 갱신!)' : ''}`).setColor(COLORS.accent);
  });
  ```
- **정수 변환**: 서버는 정수만 받는다(`Number.isInteger`). `survivalMs`는 프레임 dt를 더한 값이라 소수다. `bossScore`도 보스 피해 × 10이라 무기 피해(1.4 등) 때문에 소수일 수 있다. 그래서 `Math.round` 한다.
- **조기 반환 금지**: `create()`는 방문당 한 번 실행되므로 전송도 한 번이다. Enter/ESC로 바로 나가도 요청은 끝까지 가고, 결과만 버린다(`rankText.scene`가 null).

### I02. 명예의 전당 '순위' 탭

- Related Files:
  - `app/src/scenes/HallOfFameScene.ts` :: `HallOfFameScene.create`, `fillRanking`(new) — modify
  - `app/src/logic/rankingApi.ts` :: `fetchLeaderboard`, `shortName`, `RANKING_ROWS` — read-only

#### Details
- import 추가:
  ```ts
  import type { LeaderboardResponse } from '@shared/types';
  import { fetchLeaderboard, RANKING_ROWS, shortName } from '../logic/rankingApi';
  ```
  `formatClock`은 새 코드에서도 쓴다(유지).
- `HOF_LAYOUT`에 추가한다: `meY: 645, // '내 순위' line between the 7th row (ends 630) and the tabs (top 661)`
- 필드:
  ```ts
  /** e2e: the company ranking request */
  rankState: 'loading' | 'ready' | 'error' = 'loading';
  private visit = 0;
  private textStyle!: (x: number, y: number, value: string, size: number, color: string, bold?: boolean) => Phaser.GameObjects.Text;
  ```
- `create()`:
  - 맨 앞(useHdCamera 다음)에서 `this.rankState = 'loading'; const visit = ++this.visit;`
  - 기존 `text` 헬퍼를 만든 뒤 `this.textStyle = text;`
  - 기존 "rank page: 7 rows" 블록(`L.rankRowsY.forEach(... hof.ranks ...)`)을 **지우고** 다음으로 바꾼다:
    ```ts
    // rank page: the company top 7 from the API (filled when it answers)
    const rank = this.add.container();
    rank.add(text(L.midLeftX, L.rankRowsY[0], '불러오는 중…', 15, DIM).setOrigin(0, 0.5));
    void fetchLeaderboard().then((board) => {
      if (visit !== this.visit || !rank.scene) return; // left the screen (or came back: a newer visit owns it)
      this.fillRanking(rank, board);
    });
    ```
  - **`hof` 변수**: '기록' 탭이 `hof.best`, `hof.shopBuys`를 계속 쓰므로 `loadHallOfFame()` 호출은 그대로 둔다.
- 새 메서드:
  ```ts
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
  ```
- **함정**:
  - **`rank.removeAll(true)`**: `true`라야 이전 Text가 destroy된다. 빼면 '불러오는 중…'이 남는다.
  - **`pages.rank` 컨테이너를 새로 만들지 않는다.** `showTab()`이 `this.pages[t].setVisible`로 이 컨테이너를 켜고 끄기 때문이다.
  - **`visit` 비교**: ESC로 나갔다가 다시 들어오면 첫 요청의 응답이 늦게 도착할 수 있다. 그 응답이 새 화면의 컨테이너를 건드리지 않게 막는다. 씬 재시작 때 이전 컨테이너는 destroy되어 `rank.scene`가 null이 된다.
  - **오른쪽 칸 폭**: 466..543, 77px다. 점수는 6~7자리까지 13px bold로 들어간다(예: `1823400`은 약 60px).

### I03. e2e `hof` 갱신

- Related Files: `app/e2e/hof.mjs` — modify

#### Details
- `const t = await open();` 바로 다음에 API 가짜 응답을 건다. Playwright `page.route`는 이후의 fetch를 가로챈다.
  ```js
  let posted = null;
  let boardStatus = 200;
  const board = {
    top: [
      { rank: 1, name: '김용용', score: 182340, kills: 900, survivalMs: 420000 },
      { rank: 2, name: '테스트', score: 5123, kills: 3, survivalMs: 12500 },
    ],
    me: { rank: 2, name: '테스트', score: 5123, kills: 3, survivalMs: 12500 },
  };
  await t.page.route('**/api/leaderboard', (r) => boardStatus === 200 ? r.fulfill({ json: board }) : r.fulfill({ status: boardStatus, body: 'x' }));
  await t.page.route('**/api/scores', (r) => {
    posted = JSON.parse(r.request().postData() ?? 'null');
    return r.fulfill({ json: { score: 5123, best: { score: 5123, kills: 3, survivalMs: 12500 }, isNewBest: true, rank: 2 } });
  });
  ```
- 기존 체크 `'game over saves rank 1 and the best counters'` **다음**에 추가한다:
  ```js
  await t.sleep(300);
  const go = await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('GameOver').rankText.text);
  t.check('game over sends the run (integers) and shows the company rank',
    posted && Number.isInteger(posted.kills) && Number.isInteger(posted.survivalMs) && Number.isInteger(posted.bossScore) && go.startsWith('사내 순위 2위'), { posted, go });
  ```
- 기존 체크 `'hall of fame opens on the rank tab with the saved run'`을 바꾼다:
  - `h1` 수집 전에 `await t.page.waitForFunction(() => window.__SKY_GAME__.scene.getScene('HallOfFame').rankState !== 'loading');`
  - `h1`에 `state: s.rankState`를 더한다.
  - 조건:
    ```js
    h1.tab === 'rank' && h1.bg === 'screen-hof-rank' && h1.texts.includes('명예의 전당') && h1.state === 'ready'
      && h1.texts.includes('1  김용용') && h1.texts.includes('182340') && h1.texts.includes('내 순위 2위 · 5123점')
      && h1.texts.filter((x) => x === '—').length === 5
    ```
  - 이름: `'hall of fame rank tab shows the company top 7 and my rank'`
- ESC로 타이틀에 돌아간 뒤, 타이틀 2번째 패널로 명예의 전당을 다시 여는 기존 단계 **바로 앞**에서 `boardStatus = 500;`으로 바꾼다. 패널 클릭 뒤 `rankState !== 'loading'`을 기다리고 체크를 추가한다:
  ```js
  const err = await t.page.evaluate(() => { const s = window.__SKY_GAME__.scene.getScene('HallOfFame'); return { state: s.rankState, texts: s.pages.rank.list.map((o) => o.text) }; });
  t.check('API down: the rank tab says it cannot load', err.state === 'error' && err.texts.includes('랭킹을 불러올 수 없습니다'), err);
  ```
  이 단계의 기존 체크 `'title 2nd panel opens the hall of fame'`는 그대로 둔다.
- **다른 e2e 묶음**: route를 걸지 않으므로 게임오버의 전송이 Vite의 index.html(`text/html`)을 받아 `null`이 된다. 화면에는 아무것도 안 나오고 page error도 없다. 체크를 바꿀 필요는 없다.

## Acceptance Criteria
- [ ] 게임오버 화면이 정수 값으로 `POST /api/scores`를 한 번 보내고, 성공하면 "사내 순위 N위"를 보여 준다.
- [ ] 명예의 전당 '순위' 탭이 사내 상위 7명(빈 줄은 —)과 '내 순위'를 보여 준다. 내 줄은 하늘색이다.
- [ ] API가 없거나 실패하면 "랭킹을 불러올 수 없습니다"가 나오고, 다른 기능은 그대로다.
- [ ] '기록' 탭, 코인, 브라우저 최고 기록은 그대로다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run && npm run build` — 통과.
- `node app/e2e/run-all.mjs hof combat` — 통과. 이어서 전체 `node app/e2e/run-all.mjs`. 알려진 무작위 체크(ultimate "time charges", combat "2 unlock schedule"·"7 ultimate")는 단독으로 다시 돌린다.
- 결과 이미지: `app/e2e/out/hof-rank.png`를 `design-assets/ranking-t02.png`로 복사해 `open`한다(사내 순위 탭 모습).

## Commit Message
```text
feat(ranking): game over sends the run, the hall of fame shows the company top 7

Plan: 2026-12-21-azure-entra-deploy
Phase: P01-azure-entra-deploy
Task: T02-ranking-screens

- Game over posts the run once (integers) and shows the company rank
- The rank tab lists the company top 7 by Entra name with my rank under
  them; without the API (local dev, errors) it says it cannot load
- e2e hof: mocked API (ok and 500)
```

## 실행 중 바뀐 점
- 날짜 표시에만 쓰던 `pad2` 헬퍼를 지웠다(새 순위 화면은 날짜를 안 보여 줘 미사용 변수 오류).
- 전체 e2e에서 dash "no dash during cooldown", effects "dragon: animated…"(애니메이션 프레임 타이밍)가 한 번씩 실패했다. 변경 전 2회, 변경 후 단독 3회 연속 통과해 시점 의존 무작위 실패로 판단했다.

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: dcdcd95
