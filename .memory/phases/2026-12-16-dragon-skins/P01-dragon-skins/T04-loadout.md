# Task: T04 입장 아이템 창

## Status: pending

## Goal
판을 시작할 때(시작 화면 START → 안내 뒤, 게임 오버 뒤 Enter) 쉴드나 궁극기를 1개 이상 가지고 있으면 "아이템 선택" 창이 뜬다. 쉴드("이번 판에 가져가기")와 궁극기("ULT ×1로 시작")를 각각 켜고 끈 뒤 시작한다. 켠 것만 판당 1개 쓰인다. 둘 다 없으면 창 없이 바로 시작한다. 지금의 "궁극기 자동 사용"을 이 선택으로 바꾼다.

## Decision Summary
- [D06](../../../decisions/2026-12-16-dragon-skins.md). 기본값: 가진 아이템은 켜짐(Enter 한 번이면 예전처럼 다 쓰고 시작). 쉴드는 켜도 들고만 들어가고 게임 중 Q로 쓸 때 보관함에서 빠진다(지금 동작). 궁극기는 켜면 시작 때 1개 빠진다.
- 창은 새 씬 `LoadoutScene`(SceneKeys.Loadout). 디자인은 나중에 바뀔 수 있으니 간단한 그림(어둡게 한 시작 화면 + 판 + 글자).

## Implementation

### I01. 씬 키·등록

- Related Files:
  - `app/src/config/keys.ts` :: `SceneKeys` — modify (`Loadout: 'Loadout',` 를 `Game` 앞에)
  - `app/src/main.ts` :: `scene: [...]` — modify (`LoadoutScene`을 `HallOfFameScene` 다음, `GameScene` 앞에 넣고 import)

### I02. `LoadoutScene` (`src/scenes/LoadoutScene.ts`, new)

- Related Files:
  - `app/src/scenes/LoadoutScene.ts` :: `LoadoutChoice`, `LOADOUT_LAYOUT`, `LoadoutScene` — new
  - `app/src/logic/shop.ts` :: `loadInventory` — read-only
  - `app/src/scenes/hdCamera.ts` :: `useHdCamera` — read-only

#### Details
```ts
import Phaser from 'phaser';
import { useHdCamera } from './hdCamera';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SceneKeys, TextureKeys } from '../config/keys';
import { RENDER_SCALE } from '../logic/artScale';
import { loadInventory, type ShopItem } from '../logic/shop';

/** what the run takes from the held items (GameScene create data) */
export interface LoadoutChoice {
  shield: boolean;
  ult: boolean;
}

export const LOADOUT_LAYOUT = {
  panel: { x: 360, y: 384, w: 470, h: 300 },
  titleY: 270,
  rowY: { shield: 345, ult: 405 } as Record<ShopItem, number>,
  labelX: 150,
  toggleX: 560,
  startY: 475,
  hintY: 520,
  /** the key/click that opened this window must not start the run */
  inputDelayMs: 150,
} as const;

const GOLD = '#f3d38b';
const ROW_TEXT: Record<ShopItem, (n: number) => string> = {
  shield: (n) => `[1] 쉴드 가져가기 (Q로 사용)   보유 ${n}개`,
  ult: (n) => `[2] 궁극기 쓰기 (ULT ×1로 시작)   보유 ${n}개`,
};

export class LoadoutScene extends Phaser.Scene {
  /** e2e reads it */
  choice: LoadoutChoice = { shield: false, ult: false };
  private held: Record<ShopItem, number> = { shield: 0, ult: 0 };
  private toggles = {} as Record<ShopItem, Phaser.GameObjects.Text>;
  private openedAt = 0;
  private leaving = false;

  constructor() {
    super(SceneKeys.Loadout);
  }

  create(): void {
    useHdCamera(this);
    this.leaving = false;
    const inv = loadInventory();
    this.held = { shield: inv.shield, ult: inv.ult };
    this.choice = { shield: inv.shield > 0, ult: inv.ult > 0 };
    if (inv.shield <= 0 && inv.ult <= 0) {
      this.go(); // nothing to choose: straight into the run
      return;
    }
    this.openedAt = this.time.now;
    const L = LOADOUT_LAYOUT;
    const text = (x: number, y: number, value: string, size: number, color: string, bold = false) =>
      this.add.text(x, y, value, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', stroke: '#1a0608', strokeThickness: 3 }).setOrigin(0.5);
    this.add.image(0, 0, TextureKeys.ScreenTitle).setOrigin(0).setScale(1 / RENDER_SCALE);
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setOrigin(0);
    this.add.rectangle(L.panel.x, L.panel.y, L.panel.w, L.panel.h, 0x10142c, 0.95).setStrokeStyle(2, 0xf3d38b);
    text(GAME_WIDTH / 2, L.titleY, '아이템 선택', 26, GOLD, true);
    for (const item of ['shield', 'ult'] as const) {
      const y = L.rowY[item];
      const owned = this.held[item] > 0;
      text(L.labelX, y, ROW_TEXT[item](this.held[item]), 16, owned ? COLORS.text : COLORS.muted).setOrigin(0, 0.5);
      this.toggles[item] = text(L.toggleX, y, '', 18, COLORS.muted, true);
      this.add.zone(GAME_WIDTH / 2, y, L.panel.w - 20, 44).setInteractive({ useHandCursor: owned }).on('pointerdown', () => this.toggle(item));
    }
    const start = text(GAME_WIDTH / 2, L.startY, '시작 (Enter)', 22, COLORS.accent, true);
    this.add.zone(GAME_WIDTH / 2, L.startY, 220, 46).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.go());
    this.tweens.add({ targets: start, alpha: 0.5, duration: 500, yoyo: true, repeat: -1 });
    text(GAME_WIDTH / 2, L.hintY, '1 · 2: 켜고 끄기    ESC: 타이틀', 13, COLORS.muted);
    const kb = this.input.keyboard!;
    kb.on('keydown-ONE', () => this.toggle('shield'));
    kb.on('keydown-TWO', () => this.toggle('ult'));
    kb.on('keydown-ENTER', () => this.go());
    kb.on('keydown-SPACE', () => this.go());
    kb.once('keydown-ESC', () => this.scene.start(SceneKeys.Title));
    this.refresh();
  }

  private ready(): boolean {
    return !this.leaving && this.time.now - this.openedAt >= LOADOUT_LAYOUT.inputDelayMs;
  }

  private toggle(item: ShopItem): void {
    if (!this.ready() || this.held[item] <= 0) return;
    this.choice = { ...this.choice, [item]: !this.choice[item] };
    this.refresh();
  }

  private refresh(): void {
    for (const item of ['shield', 'ult'] as const) {
      const on = this.choice[item];
      this.toggles[item].setText(this.held[item] > 0 ? (on ? 'ON' : 'OFF') : '-').setColor(on ? COLORS.accent : COLORS.muted);
    }
  }

  private go(): void {
    if (this.leaving) return;
    if (this.toggles.shield && !this.ready()) return; // shown: respect the input delay (the instant path has no toggles)
    this.leaving = true;
    this.scene.start(SceneKeys.Game, { ...this.choice } satisfies LoadoutChoice);
  }
}
```
- `this.toggles`는 `create`마다 새로 채워진다. 바로 시작 경로에서는 `this.toggles = {} as …`로 먼저 비워야 `go()`의 판정이 맞다 → `create()` 맨 앞에 `this.toggles = {} as Record<ShopItem, Phaser.GameObjects.Text>;` 추가.
- 키 리스너는 씬 shutdown 때 Phaser가 지운다(KeyboardPlugin은 씬별). 그래도 `kb.on`을 쓰므로 `create` 재실행 때 중복이 없는지: 씬 shutdown 시 `this.input.keyboard`의 이벤트가 제거됨(Phaser 3 InputPlugin shutdown → keyboard removeAllListeners). e2e로 확인.

### I03. 시작 경로 바꾸기

- Related Files:
  - `app/src/scenes/TitleScene.ts` :: `startGame` — modify (`this.scene.start(SceneKeys.Game)` → `this.scene.start(SceneKeys.Loadout)`)
  - `app/src/scenes/GameOverScene.ts` :: `create`의 `kb.once('keydown-ENTER', () => this.scene.start(SceneKeys.Game))` — modify (→ `SceneKeys.Loadout`)

### I04. GameScene이 선택을 받기

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `create`(328~337행 아이템 부분) — modify
  - `app/src/scenes/LoadoutScene.ts` :: `LoadoutChoice` — read-only (type import)

#### Details
- 시그니처: `create(data?: Partial<LoadoutChoice>): void`. (Phaser가 `scene.start(key, data)`의 data를 create에 넘긴다.)
- 328~337행:
  ```ts
  // held items chosen in the loadout window (none when started another way): the ultimate is spent now, the shield waits for Q
  const choice = { shield: data?.shield === true, ult: data?.ult === true };
  if (choice.ult && takeItem('ult')) {
    this.run.ultCharges += 1;
    this.run.counters.items += 1;
  }
  this.run.shopShield = choice.shield && loadInventory().shield > 0 ? 1 : 0;
  ```
  주석 "shop items: a bought ultimate is spent now…"는 위 주석으로 교체.
- `useShopShield`(Q)는 그대로(`run.shopShield`가 1이면 쓰고 `takeItem('shield')`).
- 주의: `scene.restart()`(e2e)는 data 없이 다시 시작하면 Phaser가 **이전 data를 다시 쓴다**(settings.data 유지). 아이템이 다시 빠지는 일을 막기 위해 e2e의 restart는 `scene.restart({})`를 쓴다(T03의 skins.mjs는 처음부터 `.scene.restart({})`를 쓴다).

### I05. e2e

- Related Files:
  - `app/e2e/lib.mjs` :: `start` — modify
  - `app/e2e/shop.mjs` — modify (게임 안 부분)
  - `app/e2e/skins.mjs` :: `restart` — read-only (이미 `scene.restart({})`)

#### Details
- lib.mjs `start`: `await page.keyboard.press('Enter'); // guide → game` 다음 줄 대기를
  ```js
  await page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game') || window.__SKY_GAME__.scene.isActive('Loadout'));
  if (await page.evaluate(() => window.__SKY_GAME__.scene.isActive('Loadout'))) {
    await page.waitForTimeout(200); // past the window's input delay
    await page.keyboard.press('Enter'); // held items: start with the defaults (all on)
  }
  await page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game'));
  ```
- shop.mjs 게임 안 부분(START 클릭 이후)을 다음 흐름으로 교체:
  1. 저장 `{ shield: 1, ult: 1 }` → START 클릭 → 안내 클릭 → `Loadout` 활성 대기. 체크 'loadout opens with held items, both on': `choice` `{shield:true, ult:true}`, 스크린샷 `${OUT}/loadout.png`.
  2. 200ms 뒤 `'2'` 키 → choice.ult false. Enter → Game 활성.
  3. 체크 'ult off: the run starts without ULT, the ult stays held': `ultCharges === 0`, 저장 ult 1.
  4. 기존 Q 체크 두 개(쉴드 켜고 아이템 소모 / 이미 쉴드면 유지) 그대로.
  5. 게임 오버(`s.run.health = { hp: 1, invincibleUntilMs: 0, shield: false }; s.damagePlayer();` → GameOver 대기) → 저장을 `{ shield: 0, ult: 1 }`로 → Enter → Loadout 활성, 200ms 뒤 Enter → Game. 체크 'restart goes through the window; ult on: ULT x1, ult spent': ultCharges 1, 저장 ult 0, shopShield 0.
  6. 다시 게임 오버 → 저장 비움(`{ shield: 0, ult: 0 }`) → Enter → 체크 'no held items: no window, straight into the run': `Game` 활성이고 `Loadout` 비활성(잠깐 거치더라도 끝에 Game).
- 1행 주석에 "loadout window" 추가.

## Acceptance Criteria
- [ ] 아이템이 있으면 START/다시 하기 뒤 창이 뜨고, 1·2·클릭으로 켜고 끄며 Enter/Space/클릭으로 시작, ESC로 타이틀.
- [ ] 궁극기 ON → ULT ×1로 시작하고 1개 빠짐, OFF → 안 빠짐. 쉴드 ON → HUD "Q 쉴드", Q로 썼을 때만 빠짐. OFF → Q 안 됨.
- [ ] 아이템이 없으면 창 없이 바로 시작.
- [ ] 다른 e2e 전부 통과.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run` — 통과.
- `node app/e2e/run-all.mjs` — all suites passed.
- `npm run build` — 성공.
- 결과 이미지: `app/e2e/out/loadout.png`를 `design-assets/loadout-t04.png`로 복사해 `open`.

## Commit Message
```text
feat(shop): choose the held shield and ultimate before each run

Plan: 2026-12-16-dragon-skins
Phase: P01-dragon-skins
Task: T04-loadout

- A loadout window after START and after a restart toggles the held shield
  (Q in the run) and ultimate (ULT x1 at start); one of each per run
- No window when nothing is held; the ultimate is no longer spent automatically
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
