# Task: T01 궁극기 키 R → Shift

## Status: done

## Goal
궁극기를 **Shift**로 쓴다(사용자 요청). R은 아무 동작도 하지 않는다. 준비 표시 `R!`는 `SHIFT!`로 바뀐다.

## Decision Summary
- **D01([결정 문서](../../../decisions/2026-12-07-early-ease.md)):** Shift만 쓴다.
- 키를 누르고 있을 때 OS가 보내는 반복 keydown(`event.repeat === true`)은 무시한다. 그렇지 않으면 Shift를 누르고 있는 동안 ULT 사용권이 연달아 소모된다.
- 왼쪽·오른쪽 Shift는 모두 같은 키코드(16, Phaser 이름 `SHIFT`)라 둘 다 동작한다.
- 대쉬(Space)는 그대로 둔다.

## Implementation

### I01. 키 바인딩
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `create()`의 키보드 리스너(현재 402·403행 부근); modify
#### Details
- 현재:
  ```ts
  kb.on('keydown-R', this.useUltimate);
  kb.on('keydown-SPACE', this.useDash); // Shift is intentionally unbound
  ```
- 변경:
  ```ts
  // ultimate = Shift (either side); OS key-repeat is ignored so holding Shift spends one charge only
  kb.on('keydown-SHIFT', (event: KeyboardEvent) => {
    if (!event.repeat) this.useUltimate();
  });
  kb.on('keydown-SPACE', this.useDash);
  ```
- `useUltimate`(213행, `private useUltimate = (): void => { ... }`)는 그대로 둔다. 인자를 받지 않으므로 화살표 함수로 감싼다.
- `keydown-R` 리스너는 지운다(R 무동작).
- 리스너 해제는 기존 주석대로 Phaser가 씬 종료 때 처리하므로 추가 작업이 필요 없다.

### I02. HUD · 타이틀 · README
- Related Files:
  - `app/src/ui/Hud.ts` :: 생성자 `this.ultReady = make(...).setText('R!')`(61행); modify
  - `app/src/scenes/TitleScene.ts` :: 22행 안내 문구; modify
  - `README.md` :: `## 조작` 표, `## 게임 규칙`의 파워업 줄; modify
#### Details
- `Hud.ts`: `.setText('R!')` → `.setText('SHIFT!')`. 위치(`ULT_BAR_X + ULT_BAR_W + 8` = 446)는 그대로다. 14px 굵은 글씨 6자(약 55px)라 576 안에 들어간다.
- `TitleScene.ts`: `'대쉬: Space (방향키와 함께)    궁극기: R'` → `'대쉬: Space (방향키와 함께)    궁극기: Shift'`
- `README.md`:
  - 조작 표: `| R | 궁극기 (하단 게이지 100%일 때 또는 ULT 사용권 보유 시, 준비되면 `R!` 표시) |` → `| Shift | 궁극기 (하단 게이지 100%일 때 또는 ULT 사용권 보유 시, 준비되면 `SHIFT!` 표시. 누르고 있어도 1번만) |`
  - 파워업 줄: `게이지가 안 찼을 때 R로 1회 사용` → `게이지가 안 찼을 때 Shift로 1회 사용`
  - `grep -n "\bR\b\|R!" README.md`로 남은 R 궁극기 언급이 없는지 확인한다.

### I03. e2e
- Related Files (모두 modify):
  - `app/e2e/ultimate.mjs`
    - 1행 주석 `// Ultimate gauge charge, R usage, ...` → `// Ultimate gauge charge, Shift usage, ...`
    - 모든 `await t.page.keyboard.press('r');`(9·35·59·64·90·102행 부근) → `await t.page.keyboard.press('Shift');`
    - 12행 체크 이름 `'R below 100% does nothing'` → `'Shift below 100% does nothing'`
    - 25행 주석 `right before R` → `right before Shift`
    - 43행: `t.check('R! shown at 100%', before.ready && before.readyText === 'R!', before);` → `t.check('SHIFT! shown at 100%', before.ready && before.readyText === 'SHIFT!', before);`
    - **새 체크**: 27~29행 Space 체크 바로 뒤(게이지 100% 상태)에 추가한다.
      ```js
      await t.page.keyboard.press('r');
      await t.sleep(50);
      const rGauge = await t.game((s) => s.run.ultGauge);
      t.check('R no longer fires the ultimate', rGauge >= 99, rGauge);
      ```
    - **새 체크(반복 입력)**: 파일 끝 `await t.finish();` 바로 앞에 추가한다.
      ```js
      // holding Shift (OS key-repeat) spends one charge only
      await t.game((s) => { s.run.ultGauge = 0; s.run.ultCharges = 3; return 1; });
      await t.page.keyboard.down('Shift');
      await t.page.keyboard.down('Shift'); // second keydown arrives with repeat=true
      await t.sleep(50);
      await t.page.keyboard.up('Shift');
      const held = await t.game((s) => s.run.ultCharges);
      t.check('held Shift uses one charge', held === 2, held);
      ```
      - Playwright의 `keyboard.down`은 이미 눌린 키를 다시 누르면 `repeat: true`로 보낸다.
      - 파일 끝의 상태(진화·Lv24 등)가 다르면, 사용권 감소만 보도록 `const c0 = ...ultCharges`를 먼저 읽고 `held === c0 - 1`로 비교해도 된다(위에서 3으로 고정했으면 2).
  - `app/e2e/combat.mjs` 70행: `press('r')` → `press('Shift')`
  - `app/e2e/mines.mjs` 42행: `press('r')` → `press('Shift')`
  - `app/e2e/boss-gunship.mjs` 47행: `press('r')` → `press('Shift')`
  - `app/e2e/dash.mjs` 62~72행 "Shift no longer dashes" 체크는 그대로 둔다(대쉬 쿨타임·이동만 본다). 주석 `// Shift is no longer bound to the dash` → `// Shift is the ultimate now, never the dash`
- `grep -rn "press('r')" app/e2e`로 남은 곳이 없는지 확인한다.

## Acceptance Criteria
- [ ] 게이지 100%(또는 사용권 보유)에서 Shift를 누르면 궁극기가 나가고, R은 아무 일도 하지 않는다.
- [ ] Shift를 누르고 있어도 1번만 쓰인다.
- [ ] HUD 준비 표시가 `SHIFT!`, 타이틀·README가 Shift로 안내한다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs ultimate combat mines boss-gunship dash` — PASS

## Commit Message
```text
feat(keys): fire the ultimate with Shift instead of R

Plan: 2026-12-07-early-ease
Phase: P01-early-ease
Task: T01-shift-ultimate

- Shift (either side) fires the ultimate; key-repeat is ignored so holding it spends one charge
- HUD ready mark SHIFT!, title and README updated; e2e presses Shift
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
