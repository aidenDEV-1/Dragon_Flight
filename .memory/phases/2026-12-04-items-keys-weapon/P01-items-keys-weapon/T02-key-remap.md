# Task: T02 키 변경 — 궁극기 R, 대쉬 Space, Shift 제거

## Status: done

## Goal
게임 중 궁극기는 **R**, 대쉬는 **Space**(방향키를 누른 상태에서만)로 바꾸고 **Shift 바인딩은 없앤다**. 화면 안내(HUD 준비 표시, 타이틀 안내), README, e2e를 모두 새 키에 맞춘다.

## Decision Summary
- D02: 대쉬 규칙(120px, 쿨 3초, 0.1초 무적, 방향 입력 필요)과 궁극기 규칙은 그대로이고 키만 바꾼다. 타이틀의 "Enter / Space로 시작"은 유지한다.
- 순서상 T01 다음이지만 T01과 독립적이다(무기 코드를 건드리지 않음).

## Implementation

### I01. GameScene 바인딩
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `create`의 keyboard 바인딩; modify
#### Details
- 현재 코드(`create()` 안):
  ```ts
  kb.on('keydown-ESC', this.pauseGame);
  // keyboard listeners are removed by Phaser on scene shutdown (unlike game.events below)
  kb.on('keydown-SPACE', this.useUltimate);
  kb.on('keydown-SHIFT', this.useDash);
  ```
  다음으로 교체한다.
  ```ts
  kb.on('keydown-ESC', this.pauseGame);
  // keyboard listeners are removed by Phaser on scene shutdown (unlike game.events below)
  kb.on('keydown-R', this.useUltimate);
  kb.on('keydown-SPACE', this.useDash); // Shift is intentionally unbound
  ```
- `useUltimate`과 `useDash`(arrow field) 본문은 바꾸지 않는다. `useDash`는 방향 입력이 없으면 아무것도 하지 않으므로, 타이틀에서 Space로 시작할 때 생기는 키 반복 입력도 무해하다.
- 파일 안에 Shift나 Space를 언급하는 주석이 있으면 새 키에 맞게 고친다(`grep -n "Shift\|SHIFT\|Space" app/src/scenes/GameScene.ts`).

### I02. 화면 안내
- Related Files:
  - `app/src/ui/Hud.ts` :: `ultReady`; modify — `.setText('SPACE!')` → `.setText('R!')`
  - `app/src/scenes/TitleScene.ts` :: `create`; modify
#### Details
- 타이틀의 기존 안내 줄은 `text(232, '이동: 방향키 / WASD    일시정지: ESC', 15, COLORS.muted);`이다. 그 아래에 다음 줄을 추가한다.
  ```ts
  text(256, '대쉬: Space (방향키와 함께)    궁극기: R', 15, COLORS.muted);
  ```
  - 기존 최고 기록 줄(y=310)과 겹치지 않는다.
- 타이틀의 `kb.once('keydown-SPACE', start)`는 유지한다(시작 키).

### I03. README
- Related Files:
  - `README.md` :: `## 조작` 표; modify
#### Details
- 현재:
  ```
  | Shift | 대쉬 (방향키를 누른 상태에서만: 이동 방향으로 120px, 0.1초 무적, 쿨타임 3초 — 하단 DASH 바) |
  | Space | 궁극기 (하단 게이지 100%일 때) |
  ```
  교체:
  ```
  | Space | 대쉬 (방향키를 누른 상태에서만: 이동 방향으로 120px, 0.1초 무적, 쿨타임 3초 — 하단 DASH 바) |
  | R | 궁극기 (하단 게이지 100%일 때, 준비되면 `R!` 표시) |
  ```
- 조작 표의 `Enter` 줄은 `| Enter | 시작 / 다시 하기 (타이틀은 Space로도 시작) |`로 바꾼다.

### I04. e2e
- Related Files:
  - `app/e2e/ultimate.mjs`; modify
    - 1행 주석 `Space usage` → `R usage`
    - 9행 `press('Space')` → `press('r')`, 체크 이름 `'space below 100% does nothing'` → `'R below 100% does nothing'`
    - 30행 `press('Space')` → `press('r')`
    - `t.check('SPACE! shown at 100%', before.ready)` → `t.check('R! shown at 100%', before.ready && before.readyText === 'R!')`. 이를 위해 `before` 객체에 `readyText: s.hud.ultReady.text`를 추가한다.
    - **새 체크**(30행 R 사용 앞에): 게이지 100%에서 Space를 눌러도 궁극기가 나가지 않는다.
      ```js
      await t.page.keyboard.press('Space');
      await t.sleep(50);
      const spaceGauge = await t.game((s) => s.run.ultGauge);
      t.check('Space does not fire the ultimate', spaceGauge >= 99, spaceGauge);
      ```
  - `app/e2e/mines.mjs`; modify — 42행 `press('Space')` → `press('r')`
  - `app/e2e/boss-gunship.mjs`; modify — 46행 `press('Space')` → `press('r')`
  - `app/e2e/combat.mjs`; modify
    - 70행 `press('Space')` → `press('r')`(궁극기)
    - 105행 스트레스 루프의 `press('Shift')` → `press('Space')`(대쉬)
  - `app/e2e/dash.mjs`; modify
    - 1행 주석 `Shift dash` → `Space dash`
    - 16행 주석 `right + Shift` → `right + Space`
    - 21·38·47·56행 `press('Shift')` → `press('Space')`
    - 체크 이름 `'Shift without direction does nothing'` → `'Space without direction does nothing'`
    - **새 체크**(파일 끝 `await t.finish()` 앞): Shift는 더 이상 대쉬가 아니다.
      ```js
      await t.sleep(3100); // cooldown from the edge-bump dash
      await t.game((s) => { s.player.setPosition(150, 600); return 1; });
      await t.page.keyboard.down('ArrowRight');
      await t.sleep(30);
      const s0 = await t.game((s) => ({ x: s.player.x, readyAt: s.run.dash.readyAtMs }));
      await t.page.keyboard.press('Shift');
      await t.sleep(150);
      await t.page.keyboard.up('ArrowRight');
      const s1 = await t.game((s) => ({ x: s.player.x, readyAt: s.run.dash.readyAtMs }));
      t.check('Shift no longer dashes', s1.readyAt === s0.readyAt && s1.x - s0.x < 70, { s0, s1 });
      ```
- `grep -rn "'Shift'\|'Space'" app/e2e`로 남은 참조를 확인한다. `Space`는 dash.mjs, combat.mjs 대쉬, ultimate.mjs의 "Space does not fire" 체크에만 남아야 한다.

## Acceptance Criteria
- [ ] 게임 중 R은 궁극기(게이지 100%), Space는 방향키와 함께일 때 대쉬다. Shift는 아무 동작도 하지 않는다.
- [ ] HUD 준비 표시가 `R!`이고, 타이틀에 대쉬·궁극기 키 안내가 있다.
- [ ] README 조작 표가 새 키와 일치한다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs dash ultimate mines boss-gunship combat` — PASS

## Commit Message
```text
feat(input): move the ultimate to R and the dash to Space

Plan: 2026-12-04-items-keys-weapon
Phase: P01-items-keys-weapon
Task: T02-key-remap

- Shift is no longer bound; HUD shows R! when the ultimate is ready
- title and README list the new keys; e2e presses R/Space and checks Shift is inert
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: b26b937
