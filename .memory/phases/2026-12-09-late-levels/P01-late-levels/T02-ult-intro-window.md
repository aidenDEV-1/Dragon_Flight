# Task: T02 첫 Lv22 설명 창 (이 기기에서 한 번)

## Status: done

## Goal
이 브라우저에서 처음 Lv22에 도달하면 게임이 멈추고 설명 창(카드 1장)이 뜬다.
- 창 내용: 궁극기 증강이 무엇인지, Lv22·23·24에서 무엇이 좋아지는지(이동 속도 +20% 포함).
- 클릭이나 Enter로 닫는다. 닫으면 게임이 이어지고 `궁극기 증강!` 팝업이 뜬다.
- 한 번 본 뒤에는 다음 판부터 창 없이 팝업만 뜬다.

사용자 요청: "처음으로 22렙에 달성했을 때는 지금 증강 고르는것처럼 설명을 위한 고르는 창이 뜸. 이 창에는 어떻게 궁극기 증강이 되는것이고, 22~24에서 어떻게 좋아지는지 확인." 답변: "처음 이후에는 궁극기 증강!이라는 팝업 정도".

## Decision Summary
- [결정 D04](../../../decisions/2026-12-09-late-levels.md). T01이 끝난 상태에서 시작한다.
  - `onPlayerGetPowerup`에 `reachedEvolution` 분기가 있다.
  - 진화 카드 창과 `evolutionPicking`은 지워져 있다.
- '봤음' 저장은 localStorage `skyadventure.ultIntroSeen = '1'`이다. 저장소가 막혀 있으면 매 판 창이 뜨는 쪽으로 실패한다(게임은 계속 된다).
- 멈춤 방식은 옛 진화 창과 같다.
  - `physics.pause()`를 건다.
  - `update()`가 즉시 return한다(게임 시간·스폰·발사 정지).
  - 궁극기·대시·Q는 무시한다.
- Space는 궁극기 키라 닫기 키로 쓰지 않는다. 클릭과 Enter만 쓴다.

## Implementation

### I01. '봤음' 저장과 창 문구
- Related Files:
  - `app/src/logic/ultIntro.ts`: new
  - `app/src/logic/localBest.ts` :: `StorageLike`, `defaultStorage`; read-only(재사용)

#### Details
```ts
// Pure: must not import phaser.
import { defaultStorage, type StorageLike } from './localBest';

/** set once the player has closed the Lv22 ult-evolution intro on this browser */
export const ULT_INTRO_KEY = 'skyadventure.ultIntroSeen';

export function loadUltIntroSeen(storage: StorageLike | null = defaultStorage()): boolean {
  try {
    return storage?.getItem(ULT_INTRO_KEY) === '1';
  } catch {
    return false; // blocked storage: show the intro again rather than never
  }
}

export function markUltIntroSeen(storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(ULT_INTRO_KEY, '1');
  } catch {
    // ignore blocked storage
  }
}

/** Text of the one-time Lv22 intro card (GameScene lays it out). */
export const ULT_INTRO_TEXT = {
  header: 'Lv22 달성!',
  title: '궁극기 증강',
  lead: '이제부터 무기 대신 궁극기와 기동력이 강해집니다',
  how: ['궁극기(Space): 화면의 적 전멸 · 보스 피해 · 1.5초 무적', '증강 후에는 적 탄까지 지우고 게이지가 더 빨리 찹니다'],
  levels: ['Lv22  사용권 +1 · 충전 ×1.5 · 이동 속도 +20%', 'Lv23  충전 ×2', 'Lv24  충전 ×2.5 · 금빛 파동(보스 피해 15%)'],
  confirm: '확인',
  hint: '클릭 또는 Enter 키로 계속',
} as const;
```

### I02. 설명 창 UI와 흐름
- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드 `ultIntroSeen`·`ultIntroOpen`·`ultIntroLayer`(new), `create`, `useUltimate`, `useShopShield`, `useDash`, `update`, `onPlayerGetPowerup`, `openUltIntro`(new), `closeUltIntro`(new), `endRun`; modify

#### Details
- **import**
  ```ts
  import { loadUltIntroSeen, markUltIntroSeen, ULT_INTRO_TEXT } from '../logic/ultIntro';
  ```
- **필드**: 옛 `evolutionPicking`이 있던 자리에 둔다.
  ```ts
  /** the Lv22 ult intro was closed on this browser (localStorage); e2e sets it in lib.start() */
  private ultIntroSeen!: boolean;
  /** true while the one-time Lv22 intro is shown (world frozen like the boss intro) */
  private ultIntroOpen!: boolean;
  private ultIntroLayer!: Phaser.GameObjects.Container;
  ```
- **create()**: `this.hud = new Hud(this);` 바로 앞(옛 진화 카드 블록이 있던 자리)에 넣는다.
  ```ts
  this.ultIntroSeen = loadUltIntroSeen();
  this.ultIntroOpen = false;
  const ultColor = 0xb388ff;
  const ultHex = '#b388ff';
  const T = ULT_INTRO_TEXT;
  const introBox = this.add.rectangle(GAME_WIDTH / 2, 400, 460, 340, 0x1a2340, 0.95).setStrokeStyle(2, ultColor, 0.9).setInteractive({ useHandCursor: true });
  const introBtn = this.add.rectangle(GAME_WIDTH / 2, 532, 180, 38, ultColor, 1).setInteractive({ useHandCursor: true });
  introBox.on('pointerdown', () => this.closeUltIntro());
  introBtn.on('pointerdown', () => this.closeUltIntro());
  introBtn.on('pointerover', () => introBtn.setFillStyle(0xd1c4e9, 1));
  introBtn.on('pointerout', () => introBtn.setFillStyle(ultColor, 1));
  const txt = (y: number, s: string, size: number, color: string, bold = false) =>
    this.add.text(GAME_WIDTH / 2, y, s, { fontFamily: FONT_FAMILY, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' }).setOrigin(0.5);
  this.ultIntroLayer = this.add
    .container(0, 0, [
      this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setOrigin(0, 0).setInteractive(), // swallow clicks behind the card
      txt(200, T.header, 32, COLORS.accent, true),
      introBox,
      this.add.image(GAME_WIDTH / 2, 268, TextureKeys.PowerupUlt).setScale(1.5 / RENDER_SCALE),
      txt(310, T.title, 22, '#ffffff', true),
      txt(338, T.lead, 13, '#90a4ae'),
      ...T.how.map((line, i) => txt(372 + i * 20, line, 13, '#cfd8dc')),
      ...T.levels.map((line, i) => txt(428 + i * 24, line, 14, i === 0 ? ultHex : '#cfd8dc', i === 0)),
      introBtn,
      txt(532, T.confirm, 16, '#0b1020', true),
      txt(598, T.hint, 13, COLORS.muted),
    ])
    .setDepth(96)
    .setVisible(false);
  ```
  - 좌표 근거: 카드 중심 y=400, 높이 340이므로 230~570이다.
    - 아이콘 268, 제목 310, 설명 338, 방법 372·392, 레벨 428·452·476, 버튼 532
  - 헤더 200과 힌트 598은 카드 밖이다.
  - 가장 긴 줄 `Lv22  사용권 +1 · 충전 ×1.5 · 이동 속도 +20%`(14px)는 약 330px로 카드 폭 460 안에 들어간다.
  - `COLORS.accent`·`COLORS.muted`는 옛 진화 창 제목·안내에 쓰던 문자열 색이다. 타입이 number이면 `'#ffd54f'`·`'#90a4ae'`로 쓴다(tsc 확인).
  - T01에서 `RENDER_SCALE`·`TextureKeys.PowerupUlt` import를 지웠다면 다시 넣는다.
- **키**: create의 `kb.on('keydown-Q', ...)` 앞에 추가한다.
  ```ts
  // Lv22 intro: Enter closes it (Space stays the ultimate key)
  kb.on('keydown-ENTER', () => { if (this.ultIntroOpen) this.closeUltIntro(); });
  ```
- **가드**: 아래 다섯 곳에 `this.ultIntroOpen`을 넣는다. 옛 `evolutionPicking`이 있던 자리와 같다.
  - `useUltimate`, `useShopShield`, `useDash`: 첫 줄 조건 끝에 `|| this.ultIntroOpen`
  - `update()`: `if (this.run.isOver) return;` 다음 줄에 `if (this.ultIntroOpen) return; // world frozen while the Lv22 intro is shown`
  - `onPlayerGetPowerup`: `if (!powerup.active) return;` → `if (!powerup.active || this.ultIntroOpen) return;`
- **onPlayerGetPowerup**: T01의 `reachedEvolution` 분기를 바꾼다.
  ```ts
  if (reachedEvolution(prevLevel, result.powerLevel)) {
    this.run.ultCharges += 1; // ult evolution: one stored use right away
    if (!this.ultIntroSeen) {
      this.openUltIntro(); // first time on this browser: explain, the popup follows on close
      return;
    }
    this.hud.flash(EVOLUTION_FLASH);
    return;
  }
  ```
  - Lv22는 창을 열기 전에 이미 적용된다. 창이 떠 있는 동안 게임은 멈춰 있다.
- **새 메서드**: `onPlayerGetPowerup` 바로 아래에 넣는다.
  ```ts
  private openUltIntro(): void {
    this.ultIntroOpen = true;
    this.ultIntroLayer.setVisible(true);
    this.physics.pause();
  }

  /** Click / Enter: remember it on this browser, resume, then the usual popup. */
  private closeUltIntro(): void {
    if (!this.ultIntroOpen) return;
    this.ultIntroOpen = false;
    this.ultIntroLayer.setVisible(false);
    this.ultIntroSeen = true;
    markUltIntroSeen();
    this.physics.resume();
    this.hud.flash(EVOLUTION_FLASH);
  }
  ```
- **endRun**: `this.bossIntroLayer.setVisible(false);` 다음에 추가한다.
  ```ts
  this.ultIntroOpen = false;
  this.ultIntroLayer.setVisible(false);
  ```
- 보스 등장 연출과 겹치는 경우: 연출 중(`bossIntroLeftMs > 0`)에는 `update`가 먼저 return한다. 아이템 충돌도 물리가 멈춰 일어나지 않으므로 두 창이 동시에 열리지 않는다. 따로 처리하지 않는다.

### I03. 단위 테스트
- Related Files:
  - `app/test/logic/ultIntro.test.ts`: new

#### Details
```ts
import { describe, expect, it } from 'vitest';
import { loadUltIntroSeen, markUltIntroSeen, ULT_INTRO_KEY, ULT_INTRO_TEXT } from '../../src/logic/ultIntro';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('ult intro flag', () => {
  it('is unseen on a fresh browser and seen after marking', () => {
    const s = memory();
    expect(loadUltIntroSeen(s)).toBe(false);
    markUltIntroSeen(s);
    expect(s.getItem(ULT_INTRO_KEY)).toBe('1');
    expect(loadUltIntroSeen(s)).toBe(true);
  });

  it('treats missing or broken storage as unseen and never throws', () => {
    expect(loadUltIntroSeen(null)).toBe(false);
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadUltIntroSeen(broken)).toBe(false);
    expect(() => markUltIntroSeen(broken)).not.toThrow();
  });

  it('describes Lv22 / 23 / 24 and the move speed', () => {
    expect(ULT_INTRO_TEXT.levels.map((l) => l.slice(0, 4))).toEqual(['Lv22', 'Lv23', 'Lv24']);
    expect(ULT_INTRO_TEXT.levels[0]).toContain('이동 속도 +20%');
  });
});
```

### I04. e2e
- Related Files:
  - `app/e2e/lib.mjs`, `app/e2e/weapon-powerups.mjs`; modify

#### Details
- **lib.mjs** `start()`의 evaluate 끝에 `s.ultIntroSeen = true;`를 추가한다.
  - e2e는 스위트마다 새 브라우저라 localStorage가 비어 있다.
  - 이 값이 없으면 P로 Lv22를 넘는 모든 검사가 창 때문에 멈춘다.
- **weapon-powerups.mjs**: T01이 넣은 `t.check('Lv22: ult evolution applied at once ...')` 바로 뒤에 추가한다.
  ```js
  // first Lv22 on this browser: the intro card opens and freezes the game; the button closes it, stores 'seen', popup follows
  const toLv22 = () => t.game((s) => {
    s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
    s.run.powerLevel = 21; s.run.ultCharges = 0; s.player.setPosition(240, 700);
    const orig = Math.random; Math.random = () => 0.1; s.dropPowerup(240, 670); Math.random = orig;
    return 1;
  });
  await t.game((s) => { s.ultIntroSeen = false; localStorage.removeItem('skyadventure.ultIntroSeen'); return 1; });
  await toLv22();
  await t.sleep(400);
  const in0 = await t.game((s) => ({ open: s.ultIntroOpen, shown: s.ultIntroLayer.visible, lv: s.run.powerLevel, charges: s.run.ultCharges, paused: s.physics.world.isPaused, ms: s.run.elapsedMs }));
  await t.page.screenshot({ path: `${OUT}/ult-intro.png` });
  await t.sleep(200);
  const inFrozen = await t.game((s) => s.run.elapsedMs);
  await t.page.mouse.click(360, 532); // confirm button
  await t.sleep(150);
  const in1 = await t.game((s) => ({ open: s.ultIntroOpen, shown: s.ultIntroLayer.visible, seen: s.ultIntroSeen, stored: localStorage.getItem('skyadventure.ultIntroSeen'), paused: s.physics.world.isPaused, flash: s.hud.flashText.text }));
  t.check('first Lv22 opens the ult intro and freezes the game', in0.open && in0.shown && in0.lv === 22 && in0.charges === 1 && in0.paused && inFrozen === in0.ms, { in0, inFrozen });
  t.check('confirm closes it, stores seen, resumes, popup', !in1.open && !in1.shown && in1.seen && in1.stored === '1' && !in1.paused && in1.flash === '궁극기 증강!', in1);
  // Enter also closes it
  await t.game((s) => { s.ultIntroSeen = false; return 1; });
  await toLv22();
  await t.sleep(400);
  const inK0 = await t.game((s) => s.ultIntroOpen);
  await t.page.keyboard.press('Enter');
  await t.sleep(150);
  const inK1 = await t.game((s) => ({ open: s.ultIntroOpen, paused: s.physics.world.isPaused }));
  t.check('Enter closes the ult intro', inK0 && !inK1.open && !inK1.paused, { inK0, inK1 });
  // seen: next time only the popup
  await toLv22();
  await t.sleep(400);
  const inS = await t.game((s) => ({ open: s.ultIntroOpen, lv: s.run.powerLevel, flash: s.hud.flashText.text }));
  t.check('after it was seen, Lv22 shows only the popup', !inS.open && inS.lv === 22 && inS.flash === '궁극기 증강!', inS);
  ```
  - 클릭 좌표 (360, 532)는 버튼 중심이다. 뷰포트는 720×768이고 월드와 같은 좌표다.
    - 옛 진화 카드 e2e도 `mouse.click(360, 400)`을 그대로 썼다.

### I05. README
- Related Files:
  - `README.md` :: `- **무기**`; modify

#### Details
- T01에서 쓴 `Lv22부터 궁극기 증강(카드 없이 자동, ...)` 문장 뒤에 덧붙인다.
  - 문구: `. 이 브라우저에서 처음 Lv22에 도달하면 설명 창이 한 번 뜨고(클릭/Enter로 닫기), 이후에는 "궁극기 증강!" 팝업만 뜹니다`

## Acceptance Criteria
- [ ] localStorage가 빈 브라우저에서 처음 Lv22가 되면 설명 카드가 뜨고 게임이 멈춘다.
- [ ] 카드에 궁극기 증강 방식과 Lv22·23·24 효과(이동 속도 +20% 포함)가 보이고, 글자가 카드 밖으로 넘치지 않는다(육안).
- [ ] 클릭이나 Enter로 닫으면 게임이 이어지고 `궁극기 증강!` 팝업이 뜬다. Space는 창을 닫지 않는다.
- [ ] 다음 판부터(새로고침 포함) Lv22에서 창 없이 팝업만 뜬다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups ultimate combat` — `all suites passed`
- 육안 확인: `app/e2e/out/ult-intro.png`(카드 배치, 넘침 없음)

## Commit Message
```text
feat(evolution): one-time Lv22 intro card explaining the ult evolution

Plan: 2026-12-09-late-levels
Phase: P01-late-levels
Task: T02-ult-intro-window

- first Lv22 on this browser freezes the game and shows the ult evolution card (click / Enter to close)
- remembered in localStorage; afterwards only the '궁극기 증강!' popup
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
