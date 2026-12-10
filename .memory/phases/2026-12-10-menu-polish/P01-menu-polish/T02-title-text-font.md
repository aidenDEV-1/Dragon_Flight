# Task: T02 시작 화면 글씨: 최고 기록 위치·크기, START 글꼴

## Status: in_progress

## Goal
시작 화면의 '내 최고 기록'과 '보유 코인' 글씨가 판 가운데 보석(y 340~350)을 가리지 않고 조금 더 크게 보인다. SKY ADVENTURE·START ADVENTURE는 Cinzel Black, '명예의 전당' 글씨(시작 화면 입구, 명예의 전당 화면 제목)는 나눔명조 ExtraBold로 그려진다.

## Decision Summary
- [D06](../../../decisions/2026-12-10-menu-polish.md): best y 329 / 17px, coins y 361 / 16px, 폭 290px 넘으면 축소.
- [D07](../../../decisions/2026-12-10-menu-polish.md): `@fontsource/cinzel` 900을 번들. Boot는 글꼴 로드(최대 1.5초) 뒤 Title 시작.
- [D08](../../../decisions/2026-12-10-menu-polish.md): SKY ADVENTURE도 Cinzel. '명예의 전당'은 `@fontsource/nanum-myeongjo` 800.

## Implementation

### I01. 최고 기록·코인 글씨

- Related Files:
  - `app/src/scenes/TitleScene.ts` :: `TITLE_LAYOUT`, `create` — modify

#### Details
- `TITLE_LAYOUT`: `bestY: 329,` `coinsY: 361,` 그리고 새 항목 `infoMaxW: 290, // the info panel's inner width (x 214..504)` 추가. 주석에 "the panel's centre gem sits at y 340..350" 한 줄.
- `create()`의 최고 기록 글씨: 크기 16 → 17, 코인 글씨 15 → 16. 둘 다 결과를 변수로 받아 폭 맞춤:
  ```typescript
  const fit = (t: Phaser.GameObjects.Text) => (t.width > L.infoMaxW ? t.setScale(L.infoMaxW / t.width) : t);
  fit(this.text(L.bestY, best ? `내 최고 기록 ...` : '아직 기록이 없습니다', 17, best ? '#ffe9a8' : COLORS.muted, false, L.hof.x));
  fit(this.text(L.coinsY, `보유 코인 ● ${loadCoinBank()}`, 16, '#ffe9a8', false, L.hof.x));
  ```
  (문구·색은 지금 그대로.)

### I02. Cinzel 글꼴 번들·로드

- Related Files:
  - `app/package.json`, `app/package-lock.json` — modify (`npm i @fontsource/cinzel @fontsource/nanum-myeongjo`; 둘 다 dependencies, 5.x)
  - `app/src/main.ts` — modify
  - `app/src/config/constants.ts` :: `TITLE_FONT_FAMILY` — modify (새 상수)
  - `app/src/scenes/BootScene.ts` :: `create` — modify

#### Details
- 설치: `cd app && npm i @fontsource/cinzel @fontsource/nanum-myeongjo` (5.x, 둘 다 SIL OFL).
- `main.ts` 맨 위 import 묶음에:
  ```typescript
  // display fonts, bundled (no external request): Cinzel for the English titles, Nanum Myeongjo for 명예의 전당
  import '@fontsource/cinzel/900.css';
  import '@fontsource/nanum-myeongjo/800.css';
  ```
  Vite가 woff2를 dist에 함께 넣고 `@font-face`를 등록한다. 나눔명조는 unicode-range 조각 수십 개로 나뉘어 있고, 브라우저는 실제로 쓰는 글자의 조각만 받는다.
- `constants.ts` (FONT_FAMILY 아래):
  ```typescript
  export const TITLE_FONT_FAMILY = '"Cinzel", Georgia, serif';
  export const HOF_FONT_FAMILY = '"Nanum Myeongjo", "AppleMyungjo", serif';
  /** the only text drawn in HOF_FONT_FAMILY: its glyph chunks are loaded before the title opens */
  export const HOF_FONT_TEXT = '명예의 전당';
  ```
- `BootScene.create()` 마지막 줄 `this.scene.start(SceneKeys.Title);`을 바꾼다:
  ```typescript
  // canvas text keeps the fallback font if Cinzel arrives later: wait for it (at most 1.5s)
  const fonts = document.fonts
    ? Promise.all([
        document.fonts.load(`900 30px ${TITLE_FONT_FAMILY}`, 'SKY ADVENTURE START'),
        document.fonts.load(`800 24px ${HOF_FONT_FAMILY}`, HOF_FONT_TEXT), // the text picks the Hangul chunks to fetch
      ])
    : Promise.resolve();
  Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))])
    .catch(() => undefined)
    .finally(() => this.scene.start(SceneKeys.Title));
  ```
  import에 `TITLE_FONT_FAMILY`, `HOF_FONT_FAMILY`, `HOF_FONT_TEXT` 추가.
- 함정:
  - 나눔명조를 텍스트 인자 없이 `load('800 24px ...')`만 하면 기본 라틴 조각만 받고 한글 조각은 안 받아, 캔버스가 '명예의 전당'을 대체 글꼴로 그린다. 반드시 두 번째 인자로 글자를 넘긴다. `this.scene.start`가 비동기 뒤로 밀리므로 Boot가 이미 끝난 뒤 다시 불리는 경로가 없는지 확인(Boot는 처음 한 번만 실행). e2e `open()`은 Title이 켜질 때까지 기다리므로 영향 없음.

### I03. START 글자

- Related Files:
  - `app/src/scenes/TitleScene.ts` :: `create` — modify

#### Details
- 지금: `const startLabel = this.text(L.start.y, 'START ADVENTURE', 30, '#1c1206', true, L.start.x).setStroke('#ffe082', 0);`
- 바꿈: 같은 줄 뒤에 `.setFontFamily(TITLE_FONT_FAMILY).setFontStyle('900')` 를 이어 붙이고, 너무 넓으면 글자 크기를 줄인다:
  ```typescript
  const startLabel = this.text(L.start.y, 'START ADVENTURE', 30, '#1c1206', true, L.start.x)
    .setStroke('#ffe082', 0)
    .setFontFamily(TITLE_FONT_FAMILY)
    .setFontStyle('900');
  for (let size = 30; startLabel.width > 360 && size > 20; size -= 1) startLabel.setFontSize(size - 1); // the gold plate's inner width
  ```
  맥박 tween(scale 1.04)은 그대로.
- 맨 위 제목: `this.text(L.titleY, GAME_TITLE, 36, GOLD, true, L.hof.x).setFontFamily(TITLE_FONT_FAMILY).setFontStyle('900');` (36px Cinzel 'SKY ADVENTURE'는 약 330px, 제목 판 안쪽 약 420px 안에 들어감. 넘치면 START처럼 크기를 줄이는 같은 루프를 쓴다: 한도 420.)
- 입구 '명예의 전당': `const hofTitle = this.text(L.hof.y - 10, HOF_FONT_TEXT, 24, GOLD, true, L.hof.x).setFontFamily(HOF_FONT_FAMILY).setFontStyle('800');` — T03이 이 변수(`hofTitle`)를 호버 키우기 대상으로 쓴다. '순위 · 기록 보기'는 그대로.
- import에 `TITLE_FONT_FAMILY`, `HOF_FONT_FAMILY`, `HOF_FONT_TEXT` 추가.

### I03b. 명예의 전당 화면 제목

- Related Files:
  - `app/src/scenes/HallOfFameScene.ts` :: `create` — modify

#### Details
- `text(GAME_WIDTH / 2, L.titleY, '명예의 전당', 28, GOLD, true);` → `text(GAME_WIDTH / 2, L.titleY, HOF_FONT_TEXT, 28, GOLD, true).setFontFamily(HOF_FONT_FAMILY).setFontStyle('800');`
- import: `import { FONT_FAMILY, GAME_WIDTH, HOF_FONT_FAMILY, HOF_FONT_TEXT } from '../config/constants';`
- hof.mjs의 `h1.texts.includes('명예의 전당')` 검사는 글자가 같아 그대로 통과한다.

### I04. e2e

- Related Files:
  - `app/e2e/hof.mjs` — modify (마지막 Title 복귀 뒤 `title.png` 스크린샷 다음)

#### Details
  ```js
  const tf = await t.page.evaluate(() => {
    const s = window.__SKY_GAME__.scene.getScene('Title');
    const label = s.children.list.find((o) => o.type === 'Text' && o.text === 'START ADVENTURE');
    const best = s.children.list.find((o) => o.type === 'Text' && (o.text.startsWith('내 최고 기록') || o.text === '아직 기록이 없습니다'));
    const title = s.children.list.find((o) => o.type === 'Text' && o.text === 'SKY ADVENTURE');
    const hof = s.children.list.find((o) => o.type === 'Text' && o.text === '명예의 전당');
    return { family: label.style.fontFamily, title: title.style.fontFamily, hof: hof.style.fontFamily,
      loaded: document.fonts.check('900 30px "Cinzel"', 'START') && document.fonts.check('800 24px "Nanum Myeongjo"', '명예의 전당'),
      bestY: best.y, bestSize: best.style.fontSize };
  });
  t.check('title: SKY/START in Cinzel, 명예의 전당 in Nanum Myeongjo (loaded), best score above the gem',
    tf.family.includes('Cinzel') && tf.title.includes('Cinzel') && tf.hof.includes('Nanum Myeongjo') && tf.loaded && tf.bestY === 329 && tf.bestSize === '17px', tf);
  ```

## Acceptance Criteria
- [ ] 최고 기록·코인 글씨가 가운데 보석을 가리지 않고, 판 밖으로 나가지 않는다.
- [ ] SKY ADVENTURE·START ADVENTURE가 Cinzel Black으로 그려진다(새로고침 직후 첫 화면에서도).
- [ ] 시작 화면 입구와 명예의 전당 두 화면의 '명예의 전당'이 나눔명조 ExtraBold로 그려진다.
- [ ] 빌드(`npm run build`) 결과 dist에 cinzel·nanum-myeongjo woff2가 들어 있고 외부 글꼴 요청이 없다.

## Validation
- `cd app && npx tsc --noEmit && npx vitest run && npm run build && ls dist/assets | grep -ic 'cinzel\|nanum-myeongjo'` — 통과, woff2 파일 보임.
- `node app/e2e/hof.mjs && node app/e2e/shop.mjs` — PASS.
- 결과 이미지: `app/e2e/out/title.png`, 보석 부분 확대(`crop (150,290,570,400)` ×2), `hof-rank.png`를 붙여 `design-assets/title-t02.png`로 저장하고 `open`.

## Commit Message
```text
feat(screens): display fonts for the titles, best score clear of the panel gem

Plan: 2026-12-10-menu-polish
Phase: P01-menu-polish
Task: T02-title-text-font

- Best score and coins move off the centre gem and grow a size (fit to the panel)
- SKY ADVENTURE and START ADVENTURE use the bundled Cinzel Black, 명예의 전당 uses
  Nanum Myeongjo ExtraBold; Boot waits for both fonts (max 1.5s)
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
