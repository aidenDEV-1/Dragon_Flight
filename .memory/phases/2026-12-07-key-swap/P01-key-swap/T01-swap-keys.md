# Task: T01 궁극기 Space · 대쉬 Shift로 맞바꾸기

## Status: done

## Goal
궁극기 키는 **Space**, 대쉬 키는 **Shift**로 맞바꾼다(사용자 요청). 대쉬는 지금처럼 방향키를 누른 상태에서만 나간다. 준비 표시는 `SPACE!`다.

## Decision Summary
- **D01([결정 문서](../../../decisions/2026-12-07-key-swap.md)):** 두 키 모두 OS 반복 keydown(`event.repeat`)을 무시한다. R은 무동작이다.
- 타이틀 화면에서 Space로 시작하는 동작(`TitleScene`의 `kb.once('keydown-SPACE', start)`)은 그대로 둔다.
  - 시작에 쓴 같은 누름이 게임 씬의 궁극기로 이어지지는 않는다. 게임 씬 리스너는 씬이 만들어진 뒤에 등록되고, 그 뒤 반복 입력은 `repeat` 검사로 걸러진다. 게임 시작 시 게이지도 0이다.

## Implementation

### I01. 키 바인딩
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `create()`의 키보드 리스너(404~408행 부근); modify
#### Details
- 현재:
  ```ts
  // ultimate = Shift (either side); OS key-repeat is ignored so holding Shift spends one charge only
  kb.on('keydown-SHIFT', (event: KeyboardEvent) => {
    if (!event.repeat) this.useUltimate();
  });
  kb.on('keydown-SPACE', this.useDash);
  ```
- 변경:
  ```ts
  // ultimate = Space, dash = Shift (either side); OS key-repeat is ignored so holding a key acts once
  kb.on('keydown-SPACE', (event: KeyboardEvent) => {
    if (!event.repeat) this.useUltimate();
  });
  kb.on('keydown-SHIFT', (event: KeyboardEvent) => {
    if (!event.repeat) this.useDash();
  });
  ```
- `useUltimate`(213행)와 `useDash`(247행)는 인자 없는 화살표 함수 속성이다. 본문은 그대로 둔다.

### I02. HUD · 타이틀 · README
- Related Files:
  - `app/src/ui/Hud.ts` :: 61행 `.setText('SHIFT!')`; modify → `.setText('SPACE!')`
  - `app/src/scenes/TitleScene.ts` :: 22행; modify
    - `'대쉬: Space (방향키와 함께)    궁극기: Shift'` → `'대쉬: Shift (방향키와 함께)    궁극기: Space'`
    - 20행 `'Enter / Space 로 시작'`은 그대로 둔다.
  - `README.md` :: `## 조작` 표, 파워업 줄; modify
    - `| Space | 대쉬 (방향키를 누른 상태에서만: ...` 줄의 첫 칸 `Space` → `Shift`. 설명 끝 `— 하단 DASH 바)` → `— 하단 DASH 바. 누르고 있어도 1번만)`
    - `| Shift | 궁극기 (... 준비되면 `SHIFT!` 표시. 누르고 있어도 1번만) |` → 첫 칸 `Space`, `SHIFT!` → `SPACE!`
    - 두 줄의 순서는 그대로 둔다(대쉬 줄이 위).
    - 파워업 줄: `게이지가 안 찼을 때 Shift로 1회 사용` → `게이지가 안 찼을 때 Space로 1회 사용`
    - `| Enter | 시작 / 다시 하기 (타이틀은 Space로도 시작) |`는 그대로 둔다.

### I03. e2e (키 맞바꾸기)
- 같은 파일에서 Space와 Shift를 서로 바꿀 때는 **임시 표식**을 거친다. 한쪽을 먼저 바꾸면 다른 쪽과 섞이기 때문이다.
  - 예: `'Shift'` → `'__TMP__'`, `'Space'` → `'Shift'`, `'__TMP__'` → `'Space'`
- Related Files (모두 modify):
  - `app/e2e/ultimate.mjs`
    - 궁극기 누름 `press('Shift')`(9·39·63·68·94·106행 부근) → `press('Space')`
    - 26행 Space 확인 `press('Space')` → `press('Shift')`
    - 1행 주석 `Shift usage` → `Space usage`
    - 12행 체크 이름 `'Shift below 100% does nothing'` → `'Space below 100% does nothing'`
    - 25행 주석 `// Space check first: ... right before Shift, ...` → `// Shift check first: ... right before Space, ...`
    - 28~29행: 변수 `spaceGauge` → `shiftGauge`, 체크 이름 `'Space does not fire the ultimate'` → `'Shift does not fire the ultimate'`
    - `t.check('SHIFT! shown at 100%', before.ready && before.readyText === 'SHIFT!', before);` → `t.check('SPACE! shown at 100%', before.ready && before.readyText === 'SPACE!', before);`
    - 파일 끝 반복 입력 체크: 주석 `// holding Shift` → `// holding Space`, `down('Shift')`·`up('Shift')` → `'Space'`, 체크 이름 `'held Shift uses one charge'` → `'held Space uses one charge'`
    - `'R no longer fires the ultimate'` 체크는 그대로 둔다.
  - `app/e2e/combat.mjs`
    - 70행(궁극기) `press('Shift')` → `press('Space')`
    - 105행(스트레스 중 대쉬) `press('Space')` → `press('Shift')`
  - `app/e2e/mines.mjs` 42행(궁극기): `press('Shift')` → `press('Space')`
  - `app/e2e/boss-gunship.mjs` 47행(궁극기): `press('Shift')` → `press('Space')`
  - `app/e2e/dash.mjs`
    - 1행 주석 `// Space dash:` → `// Shift dash:`
    - 대쉬 누름 `press('Space')`(21·38·47·56행 부근) → `press('Shift')`
    - 주석 `// 1. right + Space → ...` 등 대쉬를 Space로 적은 주석 → `Shift`(`grep -n "Space" app/e2e/dash.mjs`로 확인)
    - 끝부분 체크를 반대로 바꾼다.
      - 주석 `// Shift is the ultimate now, never the dash` → `// Space is the ultimate now, never the dash`
      - 68행 `press('Shift')` → `press('Space')`
      - 체크 이름 `'Shift no longer dashes'` → `'Space no longer dashes'`
    - **새 체크(누르고 있기)**: `await t.finish();` 바로 앞에 추가한다. 대쉬를 Shift로 누르고 있어도 쿨타임 뒤에 다시 나가지 않는지 본다.
      ```js
      // holding Shift dashes once (key-repeat does not re-dash after the cooldown)
      await t.sleep(3100);
      await t.game((s) => { s.player.setPosition(150, 600); return 1; });
      await t.page.keyboard.down('ArrowRight');
      await t.page.keyboard.down('Shift');
      await t.sleep(50);
      const h0 = await t.game((s) => s.run.dash.readyAtMs);
      await t.page.keyboard.down('Shift'); // repeat=true while held
      await t.sleep(3200); // past the cooldown, still held
      await t.page.keyboard.down('Shift'); // another repeat
      await t.sleep(50);
      const h1 = await t.game((s) => s.run.dash.readyAtMs);
      await t.page.keyboard.up('Shift');
      await t.page.keyboard.up('ArrowRight');
      t.check('held Shift dashes once', h1 === h0, { h0, h1 });
      ```
      - `run.dash.readyAtMs`는 대쉬가 나갈 때마다 바뀐다(앞의 'Space no longer dashes' 체크가 같은 필드를 쓴다).
- `grep -rn "press('Space')\|press('Shift')\|down('Shift')\|down('Space')" app/e2e`로 결과를 다시 훑어본다.
  - 궁극기 용도는 모두 `Space`여야 한다.
  - 대쉬 용도는 모두 `Shift`여야 한다.
  - 예외는 "Space no longer dashes"와 "Shift does not fire the ultimate" 두 체크뿐이다.

## Acceptance Criteria
- [ ] Space로 궁극기가 나가고(준비 표시 `SPACE!`), Shift는 궁극기를 쓰지 않는다.
- [ ] 방향키 + Shift로 대쉬가 나가고, Space는 대쉬를 하지 않는다.
- [ ] 두 키 모두 누르고 있어도 1번만 동작한다. 타이틀의 Space 시작은 그대로다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs ultimate dash combat mines boss-gunship` — PASS

## Commit Message
```text
feat(keys): ultimate on Space, dash on Shift

Plan: 2026-12-07-key-swap
Phase: P01-key-swap
Task: T01-swap-keys

- Space fires the ultimate (ready mark SPACE!), Shift dashes with a direction held; key-repeat ignored for both
- title, README and e2e follow the swap
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
