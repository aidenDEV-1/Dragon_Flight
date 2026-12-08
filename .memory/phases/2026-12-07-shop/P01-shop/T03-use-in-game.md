# Task: T03 게임 안에서 상점 아이템 사용: 시작 ULT ×1 · Q 쉴드

## Status: done

## Goal
상점에서 산 아이템이 게임에서 동작하게 한다.
- **궁극기:** 판이 시작될 때 보관함에서 빠지고, ULT 사용권 1장(ULT ×1)으로 시작한다.
- **쉴드:** HUD에 `Q 쉴드`가 보이고, Q를 누르면 바로 쉴드(피격 1회 무효)가 켜지며 보관함에서 빠진다.
  - 이미 쉴드가 켜져 있으면 Q를 눌러도 쓰이지 않는다.
  - 쓰지 않은 쉴드는 다음 판으로 이어진다.

## Decision Summary
- **D04·D05·D06([결정 문서](../../../decisions/2026-12-07-shop.md)).** 보관함 읽기·소모는 T01의 `loadInventory`·`takeItem`만 쓴다.
- Q 입력은 궁극기·대쉬와 같은 규칙을 따른다.
  - 키를 누르고 있을 때의 반복 입력(`event.repeat`)은 무시한다.
  - 게임오버, 보스 등장 연출, 진화 카드 선택 중에는 무시한다.
- 게임 중 S 아이템 규칙(`powerups.ts`)은 그대로 둔다.

## Implementation

### I01. 판 상태
- Related Files:
  - `app/src/logic/runState.ts` :: `RunState`, `createRunState`; modify
#### Details
- `RunState`의 `ultCharges` 아래에 추가한다.
  ```ts
  /** shop shields held for this run (0..1); Q turns one into an active shield */
  shopShield: number;
  ```
- `createRunState()`의 `ultCharges: 0,` 아래에 `shopShield: 0,`을 추가한다. 실제 값은 GameScene이 시작할 때 채운다. 순수 모듈은 저장소를 읽지 않는다.

### I02. 시작 시 적용 · Q 사용
- Related Files:
  - `app/src/scenes/GameScene.ts` :: import, `create()`, `useShopShield`(new), 키 리스너; modify
#### Details
- import 추가: `import { loadInventory, takeItem } from '../logic/shop';`
- `create()` 맨 앞 `this.run = createRunState();` 바로 아래에 추가한다.
  ```ts
  // shop items: a bought ultimate is spent now (the run starts with ULT ×1); a bought shield waits for Q
  if (takeItem('ult')) this.run.ultCharges += 1;
  this.run.shopShield = loadInventory().shield;
  ```
  - `create()`는 판마다 한 번 불린다(타이틀 시작, 게임오버의 Enter 재시작 모두 `scene.start(Game)`). 그래서 궁극기는 판 하나에만 쓰인다.
- `useDash` 화살표 함수 속성(247행 부근) 다음에 추가한다.
  ```ts
  /** Q: turn a shop shield into an active shield; kept when a shield is already on. */
  private useShopShield = (): void => {
    if (!this.run || this.run.isOver || this.bossIntroLeftMs > 0 || this.evolutionPicking) return;
    if (this.run.shopShield <= 0 || this.run.health.shield) return; // already shielded: keep the item
    this.run.shopShield -= 1;
    takeItem('shield');
    this.run.health = { ...this.run.health, shield: true };
    this.hud.flash('SHIELD!');
  };
  ```
  - 쉴드 링은 `update()`(485행 부근 `this.shieldRing...setVisible(this.run.health.shield)`)가 자동으로 그린다.
  - `takeItem`이 false여도(다른 탭에서 이미 씀 등) 이번 판 재고로 이미 확인했으므로 쉴드는 켠다.
- 키 리스너(`kb.on('keydown-SHIFT', ...)` 다음)에 추가한다.
  ```ts
  kb.on('keydown-Q', (event: KeyboardEvent) => {
    if (!event.repeat) this.useShopShield();
  });
  ```
  - 이동 키 WASD에는 Q가 없어 겹치지 않는다.

### I03. HUD 표시
- Related Files:
  - `app/src/ui/Hud.ts` :: 필드, 생성자, `update()`; modify
#### Details
- 필드: `private readonly shopShieldText: Phaser.GameObjects.Text;`(`coinText` 아래)
- 생성자에서 `this.coinText = ...` 다음 줄에 추가한다.
  ```ts
  // shop shield held for this run: under the hearts
  this.shopShieldText = make(12, 36, '14px', '#4fc3f7', true).setText('Q 쉴드').setVisible(false);
  ```
  - `topTexts` 배열에 `this.shopShieldText`를 넣는다. 그래야 보스 체력 바가 나올 때 다른 상단 글자와 함께 아래로 내려간다.
    - 예: `[this.hpText, this.timeText, this.killsText, this.powerText, this.coinText, this.shopShieldText]`
- `update(run)`에서 `this.updateUlt(run);` 앞에 추가한다.
  ```ts
  this.shopShieldText.setVisible(run.shopShield > 0);
  if (run.shopShield > 0) this.shopShieldText.setAlpha(run.health.shield ? 0.4 : 1); // dim while a shield is already on
  ```

### I04. README
- Related Files:
  - `README.md`; modify
#### Details
- `## 조작` 표의 `| Space | 궁극기 ...` 줄 아래에 추가한다.
  `| Q | 상점에서 산 쉴드 사용 (보유 시 좌상단 `Q 쉴드` 표시, 이미 쉴드가 있으면 쓰이지 않음) |`
- `## 게임 규칙`의 `- **코인**: ...` 줄 아래에 추가한다.
  `- **상점**(타이틀의 "상점" 버튼 클릭): 보유 코인으로 쉴드 50 · 궁극기 150을 각 1개까지 구매. 궁극기는 다음 판을 ULT ×1로 시작(시작할 때 소모), 쉴드는 게임 중 Q로 사용(쓰기 전까지 다음 판으로 이어짐). 구매·보관은 이 브라우저에만 저장`
- 코인 줄의 `(브라우저에 저장, 점수에는 미포함)`은 그대로 둔다.

### I05. e2e
- Related Files:
  - `app/e2e/shop.mjs`; modify — T02가 남긴 `// (T03 appends the in-game checks here)` 줄을 아래로 바꾼다
#### Details
- ```js
  // in game: bought ultimate → ULT ×1 at start, bought shield → Q
  await t.page.evaluate(() => localStorage.setItem('skyadventure.shop', JSON.stringify({ shield: 1, ult: 1 })));
  await t.page.keyboard.press('Enter');
  await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
  await t.sleep(200);
  const g0 = await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; return { ult: s.run.ultCharges, stock: s.run.shopShield, shield: s.run.health.shield, hud: s.hud.shopShieldText.visible }; });
  const i0 = await ls();
  t.check('bought ultimate: the run starts with ULT x1 and the shop copy is spent', g0.ult === 1 && i0.shop.ult === 0, { g0, i0 });
  t.check('bought shield waits for Q (HUD shows Q 쉴드)', g0.stock === 1 && !g0.shield && g0.hud && i0.shop.shield === 1, { g0, i0 });
  await t.page.keyboard.press('q');
  await t.sleep(50);
  const g1 = await t.game((s) => ({ stock: s.run.shopShield, shield: s.run.health.shield, hud: s.hud.shopShieldText.visible }));
  const i1 = await ls();
  t.check('Q turns the shield on and spends the item', g1.shield && g1.stock === 0 && !g1.hud && i1.shop.shield === 0, { g1, i1 });
  // a shield is already on: Q keeps the item
  await t.page.evaluate(() => localStorage.setItem('skyadventure.shop', JSON.stringify({ shield: 1, ult: 0 })));
  await t.game((s) => { s.run.shopShield = 1; s.run.health = { ...s.run.health, shield: true }; return 1; });
  await t.page.keyboard.press('q');
  await t.sleep(50);
  const g2 = await t.game((s) => ({ stock: s.run.shopShield, shield: s.run.health.shield }));
  const i2 = await ls();
  t.check('Q with a shield already on keeps the item', g2.shield && g2.stock === 1 && i2.shop.shield === 1, { g2, i2 });
  ```
  - `t.start()`를 쓰지 않고 Enter로 직접 시작한다. 시작 직후 상태를 봐야 하기 때문이다. 확인이 짧아서(1초 이내) 보너스 드롭이나 보스 연출의 영향이 없다.
  - 무적(`invincibleUntilMs = 1e12`)을 켜서 적 탄에 쉴드가 깨지지 않게 한다. 무적 중에는 `applyHit`가 쉴드보다 먼저 반환한다.
- 다른 스위트는 새 브라우저(빈 저장소)로 시작하므로 `ultCharges` 0, `shopShield` 0이 그대로다. 영향이 없다.

## Acceptance Criteria
- [ ] 궁극기를 사 두면 다음 판을 ULT ×1(`SPACE!` 준비 표시)로 시작하고, 상점 보관함에서 빠진다.
- [ ] 쉴드를 사 두면 좌상단에 `Q 쉴드`가 보이고, Q로 쉴드가 켜지며 보관함에서 빠진다.
- [ ] 쉴드가 이미 켜져 있으면 Q를 눌러도 쓰이지 않는다(표시가 흐려짐). 쓰지 않은 쉴드는 다음 판으로 이어진다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`(새 `shop` 포함), FPS ≥ 55
  - 무작위로 흔들리는 체크(combat "2 unlock schedule"·"7 ultimate", mines "all ship kinds appear", weapon-powerups "Lv1 shot count", enemies "40s has charger"·"100s has defender")가 실패하면 해당 스위트를 다시 돌린다.

## Commit Message
```text
feat(shop): bought ultimate starts the run at ULT x1, bought shield on Q

Plan: 2026-12-07-shop
Phase: P01-shop
Task: T03-use-in-game

- run start spends a bought ultimate as one stored charge; a bought shield waits for Q
- Q turns it into the one-hit shield unless a shield is already on; HUD shows "Q 쉴드"
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
