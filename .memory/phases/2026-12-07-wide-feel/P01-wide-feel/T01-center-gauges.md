# Task: T01 하단 ULT·DASH 게이지 가운데 정렬

## Status: done

## Goal
하단 ULT 게이지(폭 300)와 DASH 게이지(폭 80)를 화면 가운데로 옮긴다. 판이 576px로 넓어진 뒤 x 90~390에 있어 왼쪽으로 치우쳐 보였다(사용자 요청).

## Decision Summary
- **D01(2026-12-07):** ULT 바 x를 `(GAME_WIDTH - ULT_BAR_W) / 2`(= 138)로 둔다. 다른 요소는 모두 이 값을 기준으로 계산되므로 함께 따라온다.
  - 따라오는 요소: DASH 바(같은 x), `ULT`·`DASH` 라벨(바 왼쪽 8px, 오른쪽 정렬), `R!`(바 끝 + 8), `ULT ×n`(바 끝, 오른쪽 정렬)
- DASH 바는 ULT 바 왼쪽 끝에 맞춘 채로 둔다(지금 디자인 유지). 높이(y)는 그대로다.

## Implementation

### I01. 상수
- Related Files:
  - `app/src/ui/Hud.ts` :: `ULT_BAR_X`, 생성자 주석; modify
#### Details
- `const ULT_BAR_X = 90;` → 아래로 바꾼다. `ULT_BAR_W` 선언보다 아래에 두어야 하므로 두 줄의 순서를 바꾼다.
  ```ts
  const ULT_BAR_W = 300;
  /** centered on the (576px) field */
  const ULT_BAR_X = (GAME_WIDTH - ULT_BAR_W) / 2;
  ```
  - `const`는 선언 전에 참조하면 오류(TDZ)가 나므로 `ULT_BAR_W`가 먼저 와야 한다.
  - `DASH_BAR_X = ULT_BAR_X`는 그대로 두며, 자동으로 138이 된다.
- 생성자 주석 `// stored ULT charges: right above the end of the ultimate bar (the dash bar only spans x 90..170)` → `// stored ULT charges: right above the end of the ultimate bar (the dash bar only covers its left 80px)`
- `GAME_WIDTH`는 이미 import되어 있다(`import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';`).

### I02. 확인
- 게이지를 좌표로 검사하는 e2e는 없다(`hud.ultReady.visible`, `hud.ultChargeText.text`, `hud.lastDashStep` 같은 상태만 본다). 고칠 e2e는 없다.
- 스크린샷으로 육안 확인한다: `app/e2e/out/dash-trail.png`, `boss-cycle-held.png`
  - `DASH`/`ULT` 라벨부터 `R!`까지 묶음이 화면 가운데 근처에 있어야 한다(바 138~438).

## Acceptance Criteria
- [ ] ULT 바가 x 138~438(가운데)에 그려지고, DASH 바·라벨·R!·ULT ×n이 함께 옮겨진다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs dash ultimate` — PASS, 스크린샷 육안 확인

## Commit Message
```text
feat(hud): center the ultimate and dash gauges on the wider field

Plan: 2026-12-07-wide-feel
Phase: P01-wide-feel
Task: T01-center-gauges

- ULT bar x = (GAME_WIDTH - 300) / 2; the dash bar, labels, R! and charge count follow it
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 3070580
