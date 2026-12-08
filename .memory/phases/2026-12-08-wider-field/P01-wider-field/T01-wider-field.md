# Task: T01 게임 판 너비 576 → 720

## Status: done

## Goal
게임 좌표를 576×768에서 **720×768**로 넓힌다. 체감 난이도는 비슷하게 유지한다.
- 가로 이동 속도와 대시 가로 거리를 ×1.25로 늘린다.
- 적 스폰은 너비 비율로 자동 조정된다.
- 궁극기 파동과 별 배경이 넓어진 화면을 덮게 한다.

사용자 요청: "UI 선명해진 거 좋은데 화면 너비도 같이 키워야 할 듯".

## Decision Summary
- [결정 D01~D03](../../../decisions/2026-12-08-wider-field.md).
- 캔버스는 `GAME_WIDTH × RENDER_SCALE`(2)라 자동으로 1440×1536이 된다. 카메라 zoom 2와 물리 경계 `setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT)`도 자동으로 따라간다.
- 화면 배치는 모두 `GAME_WIDTH / 2` 기준이라 코드 수정 없이 가운데로 온다.
  - 진화 카드: x 185 / 360 / 535
  - 상점 카드: x 230 / 490
  - 타이틀 버튼: x 360
- 바뀌는 것은 상수, 주석, 테스트 기대값, e2e 좌표다.

## Implementation

### I01. 너비와 비율 맞춤
- Related Files:
  - `app/src/config/constants.ts` :: `GAME_WIDTH`; modify
  - `app/src/scenes/GameScene.ts` :: `PLAYER_SPEED_X`; modify
  - `app/src/logic/dash.ts` :: `DASH`; modify
  - `app/src/logic/effects.ts` :: `ULT_WAVE.maxRadiusPx`; modify
  - `app/src/scenes/BootScene.ts` :: `STAR_COUNT`; modify

#### Details
- `constants.ts`:
  - 2행 주석 → `// 720x768 world shown with Scale.FIT (canvas 2x: see logic/artScale.ts)`
  - `export const GAME_WIDTH = 576;` → `export const GAME_WIDTH = 720;`
- `GameScene.ts` 56~57행:
  ```ts
  /** px/s; horizontal is 1.5x the old 480px field's 300 so crossing the 720px field takes as long */
  const PLAYER_SPEED_X = 450;
  ```
- `dash.ts`:
  - 3행 주석 → `/** distancePx = vertical; horizontal dashes go distanceXPx (1.5x, matching the 720px field vs the old 480px one) */`
  - `distanceXPx: 144` → `distanceXPx: 180`
  - `DASH_SPEED_X` 주석의 `// 1440 px/s (horizontal)` → `// 1800 px/s (horizontal)`
- `effects.ts` `ULT_WAVE`:
  - 주석 → `/** covers the 720x768 field from the ship at a bottom corner to the far top corner (≈1053) */`
  - `maxRadiusPx: 950` → `maxRadiusPx: 1060`
- `BootScene.ts`: `const STAR_COUNT = 120;` → `const STAR_COUNT = 150; // ~same density on the 720px field`
- `difficulty.ts`는 코드를 바꾸지 않는다. `SPAWN_WIDTH_SCALE = REFERENCE_FIELD_WIDTH / GAME_WIDTH`가 자동으로 480/720이 된다.
  - 177행 주석의 `(576px: ×0.833)`만 `(720px: ×0.667)`로 바꾼다.
- 다음 경계값도 `GAME_WIDTH`에서 자동으로 계산되므로 고치지 않는다: 지뢰 `maxX`, 보스 레이저 `maxX`, 보너스 아이템 x 범위, 적 스폰 x 범위, 저격형 가장자리.

### I02. 남은 576 주석
- Related Files:
  - `app/src/main.ts`, `app/src/ui/Hud.ts`, `app/src/scenes/GameScene.ts`, `app/src/scenes/hdCamera.ts`, `app/src/logic/artScale.ts`; modify (주석만)

#### Details
- `grep -rn "576" app/src`로 찾은 주석의 `576x768`·`576px`을 `720x768`·`720px`로 바꾼다.
  - `main.ts` 11행
  - `Hud.ts` 12행
  - `GameScene.ts` 282행
  - `hdCamera.ts` 4행
  - `artScale.ts` 3행
- `GameScene.ts`의 진화 카드 주석 `// centered: 113 / 288 / 463, cards 160 wide` → `// centered: 185 / 360 / 535, cards 160 wide`
- 끝난 뒤 `grep -rn "576\|288" app/src`가 아무것도 찾지 않아야 한다(숫자로 쓰인 곳이 남아 있으면 보고).

### I03. 단위 테스트 기대값
- Related Files:
  - `app/test/logic/difficulty.test.ts`; modify
  - `app/test/logic/mines.test.ts`; modify
  - `app/test/logic/boss.test.ts`; modify
  - `app/test/logic/dash.test.ts`; modify
  - `app/test/logic/effects.test.ts`; modify

#### Details
- `difficulty.test.ts`:
  - 90행: `toBeCloseTo(480 / 576, 6)` → `toBeCloseTo(480 / 720, 6)`
  - 96행: `spawnIntervalMs: 1007, // 1208 x 480/576` → `spawnIntervalMs: 805, // 1208 x 480/720`
  - 106행 주석 `// 183` → `// 147`
- `mines.test.ts` 37행: `expect(far.x).toBeCloseTo(536);` → `expect(far.x).toBeCloseTo(680);` (maxX = 720 − 40)
- `boss.test.ts` `'keeps the second laser column apart from the first'`의 세 줄을 바꾼다. BOSS_B_LASER는 minX 40, maxX 680이다.
  ```ts
  expect(pickSecondColumn(always(0.5), 100)).toBe(360);
  expect(pickSecondColumn(always(0.5), 320)).toBe(440); // 360 is too close → firstX + 120
  expect(pickSecondColumn(always(0.9), 600)).toBe(480); // 616 too close, 720 > 680 → firstX - 120
  ```
- `dash.test.ts` 51~52행:
  ```ts
  it('goes 1.5x farther sideways (180px vs 120px in 0.1s)', () => {
    expect(DASH_SPEED_X).toBe(1800);
  ```
- `effects.test.ts` 72행: `toBeLessThanOrEqual(950)` → `toBeLessThanOrEqual(1060)`
- 그 밖에 실패하는 테스트가 있으면 너비 720 기준으로 기대값을 다시 계산해 고치고 목록을 Progress에 남긴다. 규칙으로 설명되지 않는 실패는 고치지 말고 보고한다.

### I04. e2e 좌표
- Related Files:
  - `app/e2e/lib.mjs`, `app/e2e/shop.mjs`, `app/e2e/weapon-powerups.mjs`, `app/e2e/dash.mjs`, `app/e2e/combat.mjs`; modify

#### Details
- `lib.mjs` 30행: `viewport: { width: 576, height: 768 }` → `viewport: { width: 720, height: 768 }`
  - 뷰포트 비율이 게임과 같아야 클릭 좌표 = 게임 좌표가 된다.
- `shop.mjs`:
  - `mouse.click(288, 400)` → `(360, 400)` (상점 버튼)
  - `mouse.click(158, 360)` ×2 → `(230, 360)` (쉴드 카드)
  - `mouse.click(418, 360)` ×2 → `(490, 360)` (궁극기 카드)
  - `mouse.click(288, 490)` → `(360, 490)` (START ADVENTURE)
- `weapon-powerups.mjs`:
  - `mouse.click(288, 400); // middle card = beam` → `(360, 400)`
  - `s.player.setPosition(288, 700)` → `(360, 700)`
- `dash.mjs`:
  - 1행 주석 `144px sideways` → `180px sideways`
  - 27행 check: 이름 `'dash slides ~180px sideways with ~0.1s invincibility'`, 범위 `x1 - x0 >= 130 && x1 - x0 <= 220` → `x1 - x0 >= 165 && x1 - x0 <= 275`
    - 대시 180 + 150ms 동안의 이동 450 × 약 0.05초. 기존 범위가 144에 −14/+76 여유였으므로 같은 비율이다.
  - 54행 `s.player.setPosition(556, 600)` → `(700, 600)`
  - 61행 `bump.x <= 576` → `bump.x <= 720`
- `combat.mjs` 136행: `bonus.xs[0] <= 536` → `bonus.xs[0] <= 680`
- 끝난 뒤 `grep -n "576\|288\|536\|556\|158\|418" app/e2e/*.mjs`를 다시 확인한다. 위치 의미가 있는 값이 남아 있으면 720 기준으로 고친다.
  - 기체·적을 x 240 근처에 두는 좌표들은 판 안이라 그대로 둔다.

### I05. README
- Related Files:
  - `README.md`; modify

#### Details
- `- **화면**:` 항목의 앞부분을 바꾼다.
  - 지금: `3:4 세로형(게임 좌표 576×768), 창 크기에 맞춰 확대(넓어진 폭에 맞춰 가로 이동·대시 1.2배, 적 스폰 1.2배 자주)`
  - 변경: `15:16(게임 좌표 720×768), 창 크기에 맞춰 확대(처음 480 폭 대비 넓어진 만큼 가로 이동·대시 1.5배, 적 스폰 1.5배 자주)`
- 같은 항목의 `2배 해상도(1152×1536)` → `2배 해상도(1440×1536)`
- `## 조작` 표의 Shift 줄 `가로 144px` → `가로 180px`
- `## 브라우저 검증 (e2e)`에 뷰포트 언급이 있으면 720×768로 바꾼다(없으면 그대로).

## Acceptance Criteria
- [ ] 게임 판이 720×768로 넓어지고, 타이틀·상점·진화 카드·HUD·보스 바가 가운데에 맞게 배치된다.
- [ ] 가로 이동과 대시가 넓어진 판에 맞게 빨라진다(이동 450 px/s, 대시 180px). 적은 너비에 비례해 자주 나온다.
- [ ] 기체가 오른쪽 벽(720)에서 멈추고, 클릭(상점·카드·START)이 모두 동작한다.
- [ ] 궁극기 파동이 구석에서 써도 화면 전체를 덮는다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) 전체 e2e `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1` (백그라운드) — `all suites passed`, 모든 FPS ≥ 55
  - 캔버스 픽셀이 25% 늘어나므로 FPS를 꼭 본다.
  - 알려진 간헐 실패는 해당 스위트만 다시 돌린다: "100s has defender", "40s has charger", combat "2 unlock schedule"/"7 ultimate", mines "all ship kinds appear", "Lv1 shot count", effects 드래곤 날갯짓 프레임.
- 스크린샷 육안 확인: `title.png`, `shop.png`, `evolution-cards.png`, `boss-fortress-drones.png`, `enemies-mix.png`.
  - 가운데 정렬과 양옆 여백을 본다.

## Commit Message
```text
feat(field): widen the play field to 720x768

Plan: 2026-12-08-wider-field
Phase: P01-wider-field
Task: T01-wider-field

- GAME_WIDTH 720 (canvas 1440x1536); horizontal speed 450, sideways dash 180 (x1.25), spawns follow the width
- ultimate wave reaches 1060px, 150 stars; tests and e2e coordinates follow the new width
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
- 단위 테스트 추가 갱신: effects 'eases out and fades'의 반경 712.5 → 795(0.75 × 1060, 파동 반경 변경에 따른 값).
- e2e 추가 갱신: dash 'Space no longer dashes'의 이동 한계 70 → 90(걷기 속도 ×1.25; 대시는 180 이상이라 구분 유지).
- e2e 추가 갱신: sniper '네 가장자리' 오른쪽 x 552 → 696(GAME_WIDTH − 24).
- e2e 추가 갱신: combat '6 defeat' 전에 기체를 보스 x로 옮김. 보스 A 순찰 범위가 80~640으로 넓어져 가운데 기체 탄이 1.2초 안에 못 맞히는 경우가 생겼고, 보스가 살아남아 이후 요새 일정까지 밀렸다. detail도 보스 객체 대신 {x, hp}만 담아 JSON 순환 오류를 막음.
