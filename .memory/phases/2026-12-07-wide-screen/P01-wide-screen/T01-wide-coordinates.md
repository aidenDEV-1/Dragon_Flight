# Task: T01 좌표계 576×768 전환 · 경계 값 정리 · 검증

## Status: done

## Goal
게임 좌표계를 480×800 → **576×768**로 바꾼다. 화면에서는 720×960 판에 캐릭터·적·탄·아이템·보스·UI가 모두 1.25배로 보이는 것과 같다. 넓은 모니터에서 좌우 검은 여백이 줄고(3:5 → 3:4) 판이 넓어진다. 사용자 요청: "게임 전체 화면 상하좌우를 키우고, 모든 개체 크기를 그에 맞게 키워줘."

## Decision Summary
- **D01~D03(2026-12-07, [결정 문서](../../../decisions/2026-12-07-wide-screen.md)):** 판 720×960, 개체 1.25배 → 좌표계 576×768로 구현한다.
- **개체 크기·속도·판정 숫자는 바꾸지 않는다.**
  - 텍스처 크기, `DRAGON_HITBOX`, `BULLET_BODIES`, 탄속, `PLAYER_SPEED`, 반경 등은 모두 그대로다. FIT 확대가 화면에서 1.25배 효과를 낸다.
  - 바꾸는 것은 **판 경계에 묶인 값**뿐이다(아래 표).
- `main.ts`의 `scale: { mode: FIT, autoCenter: CENTER_BOTH }`와 `index.html`은 그대로다. `width/height`가 상수를 따라간다.

## Implementation

### I01. 상수
- Related Files:
  - `app/src/config/constants.ts` :: `GAME_WIDTH`, `GAME_HEIGHT`; modify
#### Details
- ```ts
  // 576x768 world shown with Scale.FIT: the same as a 720x960 board with everything at 1.25x
  export const GAME_WIDTH = 576;
  export const GAME_HEIGHT = 768;
  ```
- 이 상수를 쓰는 곳(65곳: 플레이어 시작 y `GAME_HEIGHT - 100`, 스폰 x 범위, 화면 밖 회수, HUD, 별 배경 텍스처·tileSprite, 일시정지·타이틀·게임오버 가운데 정렬, 보너스 아이템 x 범위, 저격형 가장자리 등)은 자동으로 따라온다. 고치지 않는다.

### I02. 판 경계 하드코딩 정리
- Related Files:
  - `app/src/logic/mines.ts` :: `MINE`; modify
  - `app/src/logic/boss.ts` :: `BOSS_B_LASER`; modify
  - `app/src/entities/bossA.ts` :: `BOSS_A.patrolMaxX`; modify
  - `app/src/ui/BossBar.ts` :: `BOSS_BAR.w`; modify
  - `app/src/scenes/GameScene.ts` :: `create()`의 진화 카드 x; modify
  - `app/src/entities/sniper.ts` :: `initSniper` 좌·우 레이저 y 범위; modify
#### Details
- `logic/*.ts`는 "phaser import 금지" 규칙이다. `../config/constants`는 phaser를 import하지 않는 순수 파일이라 import해도 된다(`import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';`).

| 위치 | 현재 | 변경 | 결과값 |
| :--- | :--- | :--- | :--- |
| `MINE.maxX` | `440` | `GAME_WIDTH - 40` | 536 |
| `MINE.maxY` | `740` | `GAME_HEIGHT - 60` | 708 |
| `MINE` 주석 | `keep zones inside the 480x800 field and below the HUD` | `keep zones inside the field (40px margin) and below the HUD` | — |
| `BOSS_B_LASER.maxX` | `440` | `GAME_WIDTH - 40` | 536 |
| `BOSS_A.patrolMaxX` | `400` | `GAME_WIDTH - 80` | 496 |
| `BOSS_BAR.w` | `464` | `GAME_WIDTH - 16` | 560 |
| 진화 카드 x | `85 + i * 155` | `GAME_WIDTH / 2 + (i - 1) * 155` | 133 / 288 / 443 |
| 저격형 좌·우 레이저 y | `Phaser.Math.Between(120, 680)` | `Phaser.Math.Between(120, GAME_HEIGHT - 120)` | 120~648 |

- `MINE.minX 40`, `minY 120`, `BOSS_B_LASER.minX 40`, `BOSS_A.patrolMinX 80`은 왼쪽·위 기준이라 그대로다.
- 진화 카드 주석 `// 85 / 240 / 395, cards 140 wide` → `// centered: 133 / 288 / 443, cards 140 wide`
- 저격형 edge 모드의 `Between(120, 520)`(도달 불가 경로)은 그대로 둔다.
- `BOSS_BAR`가 `as const` 객체 리터럴이면 `w: GAME_WIDTH - 16`도 그대로 쓸 수 있다. `BossBar.ts`에 `GAME_WIDTH` import를 추가한다.
- **건드리지 않는 값:**
  - 보스 등장 연출 y(줄무늬 300/420, 글자 340/392)와 진화 카드 y(230~445): 768 높이 안에서 가운데 근처라 그대로 둔다.
  - `RAY_LENGTH 1200`: 새 대각선(960)보다 길어 그대로 둔다.
  - `STAR_COUNT 120`: 면적이 15% 늘어 별이 약간 성기지만 그대로 둔다.

### I03. 단위 테스트 기대값
- Related Files:
  - `app/test/logic/mines.test.ts`; modify
    - 35행 부근: `placeMine(seq([0.99, 0, 0]), ...)` → `{ x: 40, y: 120 }`은 그대로다.
    - 37·38행: `far.x ≈ 440` → `536`, `far.y ≈ 740` → `708`
    - 43행: `{ x: 40, y: 740 }` → `{ x: 40, y: 708 }`
    - 다른 기대값이 `maxX/maxY`에서 계산된 값이면 같은 방식으로 고친다(`npm --prefix app test`로 확인).
  - `app/test/logic/boss.test.ts` :: `keeps the second laser column apart from the first`; modify
    - 새 범위 `x = 40 + r × 496`:
      ```ts
      expect(pickSecondColumn(always(0.5), 100)).toBe(288);
      expect(pickSecondColumn(always(0.5), 240)).toBe(360); // 288 is too close → firstX + 120
      expect(pickSecondColumn(always(0.9), 450)).toBe(330); // 486.4 too close, 570 > 536 → firstX - 120
      ```
  - `app/test/logic/drones.test.ts`의 `340 + s.x ≤ 480`은 더 넓어진 판에서도 참이라 그대로 둔다.

### I04. e2e 기대값 · 뷰포트
- Related Files:
  - `app/e2e/lib.mjs` :: `open()`; modify — `viewport: { width: 480, height: 800 }` → `{ width: 576, height: 768 }`(화면 1px = 게임 1px, 클릭 좌표가 게임 좌표와 같다)
  - `app/e2e/dash.mjs`; modify
    - 54행 `s.player.setPosition(460, 600)` → `setPosition(556, 600)`(오른쪽 벽 20px 앞)
    - 61행 `bump.x <= 480` → `bump.x <= 576`
  - `app/e2e/combat.mjs` 136행; modify — `bonus.xs[0] <= 440` → `<= 536`
  - `app/e2e/weapon-powerups.mjs` 133행; modify — `t.page.mouse.click(240, 400)` → `click(288, 400)`(가운데 카드 = 광선)
  - `app/e2e/sniper.mjs` 100·101행; modify — `edges.right.x === 456` → `552`, `edges.bottom.y === 760` → `728`
  - 나머지 e2e의 `240`(가로 가운데)·`600/700`(아래쪽) 좌표는 새 판 안이라 그대로 둔다. 다만 "가운데"를 뜻하는 비교(예: `Math.abs(x - 240)`)가 실패하면 `288`로 고친다.
#### Details
- 전체 실행에서 실패한 체크는 **좌표·경계 기대값 문제인지 먼저 확인**한다. 게임 규칙 문제면 고치지 말고 보고한다.
- 무작위 흔들림 체크(combat "2 unlock schedule"·"7 ultimate", mines "all ship kinds appear", weapon-powerups "Lv1 shot count", enemies "40s has charger"·"100s has defender")는 해당 스위트를 다시 돌려 확인한다.

### I05. 문서 · 육안 확인
- `README.md`: `grep -n "480\|800" README.md`로 판 크기 언급을 찾는다. 있으면 `576×768(화면 3:4)`로 바꾼다. 없으면 `## 게임 규칙` 맨 앞 근처에 한 줄 추가한다: `- **화면**: 3:4 세로형(게임 좌표 576×768), 창 크기에 맞춰 확대`
- 스크린샷 육안 확인:
  - `app/e2e/out/boss-cycle-held.png`(보스 바 폭이 화면 끝까지)
  - `weapon-powerups` 진화 카드 화면(3장이 가운데)
  - `dragon-player.png`(HUD 오른쪽 정렬, 아래 게이지)

## Acceptance Criteria
- [ ] 게임 판이 3:4 비율로 보이고, 넓은 모니터에서 좌우 여백이 전보다 줄어든다.
- [ ] 개체 크기·판정·속도 수치는 그대로이고, 화면에서는 720×960 기준 1.25배로 보인다.
- [ ] 지뢰·요새 레이저·포격함 순찰·저격형·보너스 아이템이 새 판 전체(오른쪽 끝 포함)를 쓴다.
- [ ] 보스 체력 바가 화면 폭에 맞고, 진화 카드 3장이 가운데 정렬된다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix api test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`, FPS ≥ 55

## Commit Message
```text
feat(screen): widen the board to a 576x768 world (a 720x960 view at 1.25x)

Plan: 2026-12-07-wide-screen
Phase: P01-wide-screen
Task: T01-wide-coordinates

- GAME_WIDTH/HEIGHT 576x768; sizes, hitboxes and speeds unchanged, Scale.FIT does the 1.25x
- field-bound values follow the width/height: mines, fortress laser columns, gunship patrol, boss bar, evolution cards, side snipers
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: d6ca8ab
