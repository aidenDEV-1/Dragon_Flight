# Task: T01 고해상도 렌더링 (크기 변화 없음)

## Status: done

## Goal
캔버스 내부 해상도를 1152×1536(2배)으로 올린다. 게임 좌표 576×768과 화면에 보이는 크기·배치는 그대로 둔다. 큰 화면이나 Retina에서 브라우저가 캔버스를 늘려 생기는 흐림이 줄어야 한다.

사용자 요청: "디자인적인 요소가 잘 안 보인다".

## Decision Summary
- [결정 D01·D05](../../../decisions/2026-12-08-hd-bigger-art.md):
  - 게임 config의 width·height만 2배로 한다.
  - 모든 표시 씬의 메인 카메라를 `setOrigin(0, 0).setZoom(2)`로 둬서, 월드 (x, y)가 캔버스 (2x, 2y)에 그려지게 한다.
  - 크기 확대는 T02·T03에서 한다.
- `setScrollFactor(0)`인 HUD도 카메라 zoom을 받는다. origin이 (0,0)이고 scroll이 0이라 위치가 그대로 맞는다. `centerOn`은 쓰지 않는다. scroll이 생기면 HUD가 어긋난다.

## Implementation

### I01. 배율 상수 (순수 모듈)
- Related Files:
  - `app/src/logic/artScale.ts`; new

#### Details
- ```ts
  // Pure: must not import phaser.

  /** The canvas is drawn at this multiple of the 576x768 world (camera zoom); textures marked HD are drawn at this pixel density. */
  export const RENDER_SCALE = 2;
  ```
- T02·T03가 이 파일에 `PLAYER_ART_SCALE`·`ENEMY_ART_SCALE`을 추가한다.

### I02. 게임 크기·글자 해상도
- Related Files:
  - `app/src/main.ts`; modify

#### Details
- import에 `import { RENDER_SCALE } from './logic/artScale';`를 추가한다.
- `new Phaser.Game({...})` **앞**에 글자 해상도 패치를 넣는다.
  ```ts
  // every scene.add.text renders at the canvas resolution (the camera zooms the 576x768 world by RENDER_SCALE)
  const addText = Phaser.GameObjects.GameObjectFactory.prototype.text;
  Phaser.GameObjects.GameObjectFactory.prototype.text = function (this: Phaser.GameObjects.GameObjectFactory, ...args: Parameters<typeof addText>) {
    return addText.apply(this, args).setResolution(RENDER_SCALE);
  };
  ```
  - Phaser는 import 시점에 `GameObjectFactory.register('text', fn)`로 prototype에 `text`를 등록한다. 그래서 이 시점에 덮어쓸 수 있다.
  - TS가 `Parameters<typeof addText>`를 받지 않으면 `...args: [number, number, string | string[], Phaser.Types.GameObjects.Text.TextStyle?]`로 쓴다.
- config를 바꾼다.
  - `width: GAME_WIDTH` → `width: GAME_WIDTH * RENDER_SCALE`
  - `height: GAME_HEIGHT` → `height: GAME_HEIGHT * RENDER_SCALE`
  - `scale`(FIT, CENTER_BOTH)은 그대로 둔다.
  - 화면 비율은 3:4 그대로라 FIT 결과(보이는 크기)는 같다.

### I03. 카메라 헬퍼와 각 씬 적용
- Related Files:
  - `app/src/scenes/hdCamera.ts`; new
  - `app/src/scenes/TitleScene.ts`, `ShopScene.ts`, `GameScene.ts`, `PauseScene.ts`, `GameOverScene.ts` :: `create()`; modify

#### Details
- `hdCamera.ts`:
  ```ts
  import Phaser from 'phaser';
  import { RENDER_SCALE } from '../logic/artScale';

  /** Shows the 576x768 world on the 2x canvas: world (x, y) -> canvas (x*2, y*2). Call first in every displaying scene's create(). */
  export function useHdCamera(scene: Phaser.Scene): void {
    scene.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
  }
  ```
- 다섯 씬의 `create()` 첫 줄에 `useHdCamera(this);`를 넣고 import를 추가한다.
  - BootScene은 텍스처만 만들고 아무것도 표시하지 않으므로 넣지 않는다.
  - PauseScene·GameOverScene은 GameScene 위에 겹쳐 뜨는 씬이다. 씬마다 카메라가 따로 있으므로 반드시 각각 넣는다. 빠뜨리면 반투명 덮개와 글자가 왼쪽 위 1/4 크기로 그려진다.

### I04. 물리 경계
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `create()`; modify

#### Details
- Arcade 월드 경계는 기본값이 게임 config 크기(이제 1152×1536)다. 그래서 `useHdCamera(this);` 바로 다음에 추가한다.
  ```ts
  this.physics.world.setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT); // world stays 576x768 (the canvas is 2x)
  ```
  - 빠뜨리면 기체가 화면 오른쪽·아래로 나갈 수 있다(`setCollideWorldBounds`). e2e "edge bump stops at the wall"이 잡아낸다.
- 카메라 `shake`·`flash`는 카메라 비율 기준이라 그대로 둔다.
- `cameras.main.width`나 `this.scale.width`를 읽는 코드는 없다(계획 시 grep으로 확인). 새로 쓰지 않는다. 위치 계산은 계속 `GAME_WIDTH`·`GAME_HEIGHT`로 한다.

### I05. 확인
- 입력:
  - e2e 뷰포트는 576×768이다. 마우스 좌표는 Scale Manager가 캔버스 좌표(×2)로, 카메라가 월드 좌표로 바꾼다.
  - 그래서 기존 클릭 좌표(`mouse.click(288, 400)` 등)가 그대로 맞아야 한다. shop·weapon-powerups 스위트가 확인한다.
- 선명도: scratchpad에 playwright 스크립트를 만들어 확인한다(`app/e2e/lib.mjs`의 `CHROME_PATH` 사용).
  - `browser.newPage({ viewport: { width: 576, height: 768 }, deviceScaleFactor: 2 })`로 `http://localhost:5180/`을 연다.
  - Enter를 누르고 1초 뒤 스크린샷을 찍는다.
  - 기체 주변과 HUD 글자를 잘라 확대해, 변경 전 같은 방식으로 찍은 것과 비교한다.
  - 기대: 글자와 테두리 선이 덜 번진다. 스프라이트는 아직 1배 밀도라 큰 차이가 없어도 된다(T02·T03에서 해결).

## Acceptance Criteria
- [ ] 캔버스 내부 크기가 1152×1536이고, 화면 배치·크기는 변경 전과 같다(스크린샷 비교).
- [ ] 클릭(상점·진화 카드)과 키 입력, 벽 충돌이 그대로 동작한다.
- [ ] HUD·메뉴 글자가 선명해진다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) 전체 e2e `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1` (백그라운드) — `all suites passed`, FPS ≥ 55
  - 해상도 4배(픽셀 수)라 FPS를 꼭 본다. 55 미만이면 멈추고 보고한다.
  - 알려진 간헐 실패는 해당 스위트만 다시 돌린다: "100s has defender", "40s has charger", combat "2 unlock schedule"/"7 ultimate", mines "all ship kinds appear", "Lv1 shot count".
- I05 선명도 비교 스크린샷.

## Commit Message
```text
feat(display): render the 576x768 world on a 2x canvas

Plan: 2026-12-08-hd-bigger-art
Phase: P01-hd-bigger-art
Task: T01-hd-render

- canvas 1152x1536, every scene's camera zoom 2 from the top-left; world and layout unchanged
- arcade bounds pinned to 576x768; all texts render at resolution 2
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 242d048
