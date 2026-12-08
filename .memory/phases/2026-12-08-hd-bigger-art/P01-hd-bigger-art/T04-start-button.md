# Task: T04 타이틀 "START ADVENTURE" 시작 버튼

## Status: done

## Goal
타이틀 화면의 "상점" 버튼 아래에 크게 눈에 띄는 **"START ADVENTURE"** 버튼을 만든다. 이 버튼을 클릭하면 게임이 시작된다. 지금은 키보드(Enter·Space)로만 시작할 수 있다.

사용자 요청: "START ADVENTURE라는 시작 버튼도 상점 아래에 크게 생성. 클릭으로 입장 가능하게."

## Decision Summary
- [결정 D06](../../../decisions/2026-12-08-hd-bigger-art.md).
- 클릭 처리는 상점 버튼과 같은 방식이다: `rectangle` + `setInteractive({ useHandCursor: true })` + `on('pointerdown')`.
- 같은 `started` 가드를 써서 Enter·Space·상점·시작 버튼이 겹쳐 두 화면이 뜨지 않게 한다.
- Enter·Space 시작은 그대로 둔다. e2e `lib.mjs`의 `start()`가 Enter로 시작한다.
- T01 이후라면 카메라가 2배 확대 중이지만, 좌표는 576×768 월드 기준 그대로 쓴다.

## Implementation

### I01. 시작 버튼
- Related Files:
  - `app/src/scenes/TitleScene.ts` :: `create()`; modify

#### Details
- 지금 구조:
  - 상점 버튼은 `this.add.rectangle(cx, 400, 160, 44, ...)`이다(y 378~422).
  - 그 아래 `const start = () => { if (started) return; started = true; this.scene.start(SceneKeys.Game); };`가 있다.
- **`const start = ...` 선언 바로 다음**, `kb.once('keydown-ENTER', start);` 앞에 추가한다. `start`를 재사용하기 위해서다.
  ```ts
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
  ```
  - 버튼 범위는 x 128~448, y 454~526이다. 상점 버튼(아래 끝 422)과 32px 떨어진다.
  - 글자는 상자보다 나중에 만들어 위에 그린다. 클릭은 상자가 받는다.
  - 펄스로 크기가 1.04배가 되어도 hit area가 함께 커지므로 클릭에는 문제가 없다.
  - 씬을 떠나면 tween이 정리된다(씬 shutdown 때 TweenManager가 비워짐). 따로 정리하지 않는다.
- 안내 문구 `text(200, 'Enter / Space 로 시작', 20, COLORS.text);`를 `text(200, 'Enter / Space 또는 아래 버튼으로 시작', 20, COLORS.text);`로 바꾼다.
- 위쪽 주석 `// Guard so Enter, Space and the shop button cannot start two scenes.`를 `// Guard so Enter, Space, the shop and the start button cannot start two scenes.`로 바꾼다.

### I02. e2e
- Related Files:
  - `app/e2e/shop.mjs`; modify

#### Details
- 게임 안 확인 블록의 시작 줄을 바꾼다. 이렇게 하면 "클릭으로 입장"을 실제로 검증한다(Enter 시작은 모든 스위트의 `t.start()`가 계속 검증한다).
  - 지금(46행 부근): `await t.page.keyboard.press('Enter');`
  - 변경:
    ```js
    await t.page.mouse.click(288, 490); // START ADVENTURE button
    ```
  - 바로 다음 줄 `await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));`는 그대로 둔다.
- 그 바로 앞(ESC로 타이틀에 돌아온 뒤)에 스크린샷을 추가한다: `await t.page.screenshot({ path: \`${OUT}/title.png\` });`
- 이어지는 check(`bought ultimate: the run starts with ULT x1 ...`)가 통과하면 클릭 시작이 동작한 것이다. 추가로 check를 하나 넣는다.
  ```js
  t.check('START ADVENTURE click starts the game', await active('Game'), '');
  ```
  - 위치: `waitForFunction(... 'Game')` 줄 바로 다음.

### I03. README
- Related Files:
  - `README.md` :: `## 조작` 표; modify

#### Details
- `| Enter | 시작 / 다시 하기 (타이틀은 Space로도 시작) |`를 `| Enter | 시작 / 다시 하기 (타이틀은 Space 또는 START ADVENTURE 버튼 클릭으로도 시작) |`로 바꾼다.

## Acceptance Criteria
- [ ] 타이틀에서 상점 버튼 아래에 큰 노란 "START ADVENTURE" 버튼이 은은하게 커졌다 작아지며 보인다.
- [ ] 버튼을 클릭하면 게임이 시작된다. Enter·Space 시작도 그대로다.
- [ ] 버튼과 상점·Enter를 거의 동시에 눌러도 화면이 하나만 열린다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs shop ultimate` — PASS
- `app/e2e/out/title.png` 육안 확인:
  - 버튼이 상점 아래에 겹치지 않고 크게 보인다.
  - 글자가 버튼 안에 들어온다. 30px "START ADVENTURE"는 약 280px로, 폭 320 안이다. 넘치면 글자를 26px로 줄인다.

## Commit Message
```text
feat(title): big START ADVENTURE button under the shop, click to play

Plan: 2026-12-08-hd-bigger-art
Phase: P01-hd-bigger-art
Task: T04-start-button

- gold 320x72 button with a gentle pulse; shares the start guard with Enter / Space / shop
- shop e2e enters the game by clicking it
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 2271e01
