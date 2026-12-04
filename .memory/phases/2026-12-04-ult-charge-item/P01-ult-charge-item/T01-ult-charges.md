# Task: T01 궁극기 사용권 상태 · R 처리 · HUD

## Status: done

## Goal
판 상태에 궁극기 사용권 보유 수(`ultCharges`)를 추가한다. R을 누르면 다음 순서로 처리한다.
1. 게이지가 100%면 게이지를 쓴다.
2. 아니면 사용권 1개를 써서 **게이지와 상관없이** 궁극기를 쓴다. 이때 게이지는 그대로 두고 계속 찬다.

HUD는 궁극기 바 오른쪽 위에 `ULT ×N`을 표시하고, 쓸 수 있을 때 `R!`을 깜빡인다. 사용권을 주는 아이템은 T02에서 추가한다. 이 Task에서는 e2e가 상태를 직접 넣어 검증한다.

## Decision Summary
- D01: 상한은 없다. 게이지를 먼저 쓴다. 효과는 어느 쪽을 쓰든 같다. 판마다 0에서 시작한다(`createRunState`).
- 순수 로직(`logic/ultimate.ts`)에 "무엇을 쓸지" 결정 함수를 두고, GameScene은 그 결과에 따라 상태만 바꾼다.

## Implementation

### I01. 순수 규칙 · 상태
- Related Files:
  - `app/src/logic/ultimate.ts` :: `UltSource`, `pickUltSource`; modify
  - `app/src/logic/runState.ts` :: `RunState.ultCharges`, `createRunState`; modify
#### Details
- `ultimate.ts`(`canUseUlt` 아래):
  ```ts
  export type UltSource = 'gauge' | 'charge';

  /** Gauge first (keeps stored charges); a stored charge works at any gauge level. null = nothing to spend. */
  export function pickUltSource(gauge: number, charges: number): UltSource | null {
    if (canUseUlt(gauge)) return 'gauge';
    if (Number.isFinite(charges) && charges >= 1) return 'charge';
    return null;
  }
  ```
- `runState.ts`:
  - `RunState`에 `ultGauge` 다음 줄로 `/** stored ultimate uses from ULT items; spent when the gauge is not full */ ultCharges: number;`를 추가한다.
  - `createRunState()`에 `ultCharges: 0,`를 추가한다(`ultGauge: 0,` 다음).

### I02. GameScene `useUltimate`
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `useUltimate`(arrow field); modify
#### Details
- 현재 앞부분:
  ```ts
  private useUltimate = (): void => {
    if (!this.run || this.run.isOver || this.bossIntroLeftMs > 0 || !canUseUlt(this.run.ultGauge)) return;
    const now = this.run.elapsedMs;
    this.run.ultGauge = 0;
  ```
- 교체:
  ```ts
  private useUltimate = (): void => {
    if (!this.run || this.run.isOver || this.bossIntroLeftMs > 0) return;
    const source = pickUltSource(this.run.ultGauge, this.run.ultCharges);
    if (!source) return;
    const now = this.run.elapsedMs;
    // a full gauge is spent first; a stored charge leaves the gauge untouched (it keeps filling)
    if (source === 'gauge') this.run.ultGauge = 0;
    else this.run.ultCharges -= 1;
  ```
  - 나머지 본문(처치 루프, 보스 피해, 무적, 파동, 섬광, `ULTIMATE!`)은 그대로다.
- import: `../logic/ultimate`에서 `pickUltSource`를 추가한다. `canUseUlt`가 이 파일에서 더 이상 쓰이지 않으면 import에서 뺀다(`grep -n "canUseUlt" app/src/scenes/GameScene.ts`).

### I03. HUD
- Related Files:
  - `app/src/config/constants.ts` :: `COLORS`; modify — `ultCharge: '#b388ff',`를 추가한다(문자열 색은 `text`, `accent` 근처에).
  - `app/src/ui/Hud.ts` :: `ultChargeText`(신규 필드), 생성자, `updateUlt`; modify
#### Details
- 필드: `private readonly ultChargeText: Phaser.GameObjects.Text;`
- 생성자: `this.ultReady = make(...)` 다음 줄에 추가한다.
  ```ts
  // stored ULT charges: right above the end of the ultimate bar (the dash bar only spans x 90..170)
  this.ultChargeText = make(ULT_BAR_X + ULT_BAR_W, ULT_BAR_Y - 18, '13px', COLORS.ultCharge, true).setOrigin(1, 0).setVisible(false);
  ```
- `updateUlt(run)`: 현재 끝부분은 다음과 같다.
  ```ts
  const ready = pct >= 100;
  this.ultReady.setVisible(ready);
  if (ready) this.ultReady.setAlpha(Math.floor(run.elapsedMs / 250) % 2 ? 0.4 : 1);
  ```
  다음으로 교체한다.
  ```ts
  const charges = run.ultCharges;
  this.ultChargeText.setVisible(charges > 0);
  if (charges > 0) setIfChanged(this.ultChargeText, `ULT ×${charges}`);
  const ready = pct >= 100 || charges > 0;
  this.ultReady.setVisible(ready);
  if (ready) this.ultReady.setAlpha(Math.floor(run.elapsedMs / 250) % 2 ? 0.4 : 1);
  ```
  - `setIfChanged`는 같은 파일에 이미 있는 헬퍼다(텍스트가 바뀔 때만 다시 그린다).
  - 바 색은 게이지 기준 그대로다(100%일 때만 밝은 금색).

### I04. 테스트
- Related Files:
  - `app/test/logic/ultimate.test.ts`; modify (없으면 new. `ls app/test/logic/ultimate.test.ts`로 확인) — `describe('pickUltSource')`:
    - `(100, 0)` → `'gauge'`, `(100, 3)` → `'gauge'`(게이지 먼저)
    - `(40, 1)` → `'charge'`, `(0, 5)` → `'charge'`
    - `(99.9, 0)` → `null`, `(50, NaN)` → `null`
  - `app/e2e/ultimate.mjs`; modify — 파일 끝 `await t.finish()` 앞에 추가한다.
    ```js
    // stored charges: usable below 100% (gauge untouched), a full gauge is spent first, label hidden at zero
    await t.game((s) => { s.run.ultGauge = 30; s.run.ultCharges = 2; return 1; });
    await t.sleep(50);
    const c0 = await t.game((s) => ({ ready: s.hud.ultReady.visible, label: s.hud.ultChargeText.text, shown: s.hud.ultChargeText.visible }));
    await t.page.keyboard.press('r');
    await t.sleep(50);
    const c1 = await t.game((s) => ({ charges: s.run.ultCharges, gauge: Math.floor(s.run.ultGauge), flash: s.hud.flashText.text }));
    t.check('a stored charge fires the ultimate below 100% and keeps the gauge', c0.ready && c0.shown && c0.label === 'ULT ×2' && c1.charges === 1 && c1.gauge >= 30 && c1.flash === 'ULTIMATE!', { c0, c1 });
    await t.game((s) => { s.run.ultGauge = 100; return 1; });
    await t.page.keyboard.press('r');
    await t.sleep(50);
    const c2 = await t.game((s) => ({ charges: s.run.ultCharges, gauge: Math.floor(s.run.ultGauge) }));
    t.check('a full gauge is spent before stored charges', c2.charges === 1 && c2.gauge < 1, c2);
    await t.game((s) => { s.run.ultCharges = 0; return 1; });
    await t.sleep(50);
    const c3 = await t.game((s) => ({ shown: s.hud.ultChargeText.visible, ready: s.hud.ultReady.visible }));
    t.check('charge label hidden at zero', c3.shown === false && c3.ready === false, c3);
    ```
    - 이 시점까지 앞선 체크에서 궁극기를 이미 썼으므로 게이지는 약 0~5%다. `c3.ready === false`는 게이지가 100% 미만이라 성립한다.
    - `R below 100% does nothing` 체크(파일 앞부분)는 `ultCharges`가 0인 상태라 그대로 통과해야 한다.

## Acceptance Criteria
- [ ] 사용권이 있으면 게이지 30%에서도 R로 궁극기가 나가고, 사용권은 1개 줄며, 게이지는 그대로다.
- [ ] 게이지 100%와 사용권이 함께 있으면 게이지를 먼저 쓴다.
- [ ] HUD에 `ULT ×N`이 보이고(0이면 숨김), 쓸 수 있을 때 `R!`이 깜빡인다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs ultimate boss-gunship mines combat` — PASS

## Commit Message
```text
feat(ultimate): store extra ultimate charges and spend them when the gauge is not full

Plan: 2026-12-04-ult-charge-item
Phase: P01-ult-charge-item
Task: T01-ult-charges

- R spends a full gauge first, otherwise one stored charge (gauge keeps filling)
- HUD shows ULT xN above the ultimate bar and R! whenever an ultimate is available
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 1b4e81f
