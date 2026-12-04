# Task: T04 보스 등장 연출 (잠깐 멈춤 → WARNING → 바로 재개)

## Status: done

## Goal
보스가 나오는 순간 게임이 **0.9초 멈춘다**. 그동안 화면에 다음 연출이 나온다.
- 화면이 어두워진다.
- 빨간 띠 2줄이 양옆에서 밀려 들어온다.
- 큰 `WARNING` 글자가 깜빡인다.
- 보스 이름(`포격함`/`요새`)이 표시된다.

연출이 끝나면 화면이 짧게 흔들리며 **바로 재개**된다. 지금은 HUD에 `WARNING! BOSS` 글자만 잠깐 떠서 등장감이 약하다.

전체 e2e 통합 검증은 T05에서 한다. 다만 이 Task에서 `lib.mjs`를 바꾸므로, 보스 관련 스위트는 여기서 돌린다.

## Decision Summary
- D05:
  - **멈춤 방식:** 0.9초(`BOSS_INTRO.durationMs = 900`) 동안 물리 세계를 멈추고(`physics.pause()`), `update()`의 게임 로직을 건너뛴다.
  - **게임 시간:** 멈춘 동안 `run.elapsedMs`가 흐르지 않는다. 그래서 보스 등장(2초), 무적, 쿨타임, 보너스 타이머가 모두 멈췄다가 그대로 이어진다.
  - **연출 시간:** 연출 경과는 `update`의 `delta`를 누적해 계산한다. 그래서 ESC 일시정지 중에는 연출도 멈춘다.
- **입력:** 멈춘 동안 R(궁극기)과 Space(대쉬)는 무시한다. ESC 일시정지는 허용한다.
- **e2e:** 보스를 강제로 부르는 기존 스위트가 많다(`coins`, `boss-*`, `combat`, `mines` 등). 이들의 타이밍을 지키기 위해 `lib.mjs`의 `start()`가 연출을 끈다(`bossIntroMs = 0`). 이는 보너스 드롭을 끄는 기존 방식과 같다. 연출 자체는 `effects.mjs`의 새 체크가 다시 켜서 검증한다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/effects.ts` :: `BOSS_INTRO`, `BossIntroFrame`, `bossIntroFrame`; modify (Phaser import 금지)
#### Details
- ```ts
  export const BOSS_INTRO = {
    durationMs: 900,
    fadeInMs: 150,
    fadeOutMs: 150,
    overlayAlpha: 0.45,
    stripeSlideMs: 200,
    blinkMs: 150,
    /** WARNING stops blinking (stays on) from here until the fade-out */
    steadyFromMs: 600,
    depth: 95,
  } as const;

  export interface BossIntroFrame {
    /** dark overlay alpha */
    overlayAlpha: number;
    /** 0 → 1: red stripes slide in from the sides */
    stripe: number;
    /** WARNING / name text alpha (blink, then steady, then fade out) */
    textAlpha: number;
  }

  /** ms since the intro started → frame values; null once it is over (or before it starts). */
  export function bossIntroFrame(sinceMs: number, durationMs: number = BOSS_INTRO.durationMs): BossIntroFrame | null;
  ```
- 구현 규칙(`s = sinceMs`, `d = durationMs`):
  1. `!(s >= 0) || s >= d`이면 `null`을 반환한다.
  2. 페이드 계수 `fade = Math.min(1, s / fadeInMs, (d - s) / fadeOutMs)`
  3. `overlayAlpha = BOSS_INTRO.overlayAlpha * fade`
  4. `stripe = 1 - (1 - Math.min(1, s / stripeSlideMs)) ** 2`(ease-out)
  5. `blinkOn = s >= steadyFromMs || Math.floor(s / blinkMs) % 2 === 0`
  6. `textAlpha = blinkOn ? fade : 0.25 * fade`

### I02. GameScene
- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드 `bossIntroMs`, `bossIntroLeftMs`, `bossIntroSinceMs`, `bossIntro`(컨테이너 요소들), `create`, `update`, `spawnBoss`, `useUltimate`, `useDash`, `updateBossIntro`(신규), `endRun`; modify
#### Details
- 필드:
  ```ts
  /** boss intro length; e2e sets 0 in lib.start() to keep boss timings deterministic */
  private bossIntroMs!: number;
  /** > 0 while the intro freeze is running */
  private bossIntroLeftMs!: number;
  private bossIntroSinceMs!: number;
  private bossIntroLayer!: Phaser.GameObjects.Container;
  private bossIntroOverlay!: Phaser.GameObjects.Rectangle;
  private bossIntroStripes!: [Phaser.GameObjects.Rectangle, Phaser.GameObjects.Rectangle];
  private bossIntroTitle!: Phaser.GameObjects.Text;
  private bossIntroName!: Phaser.GameObjects.Text;
  ```
- `create()`: HUD 생성(`this.hud = new Hud(this);`) **앞**에 추가한다. 레이어 depth는 95라서 HUD(100) 아래에 그려진다.
  ```ts
  this.bossIntroMs = BOSS_INTRO.durationMs;
  this.bossIntroLeftMs = 0;
  this.bossIntroSinceMs = 0;
  this.bossIntroOverlay = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 1).setOrigin(0, 0);
  this.bossIntroStripes = [
    this.add.rectangle(0, 300, GAME_WIDTH, 6, 0xff1744).setOrigin(0, 0.5),
    this.add.rectangle(0, 420, GAME_WIDTH, 6, 0xff1744).setOrigin(0, 0.5),
  ];
  this.bossIntroTitle = this.add
    .text(GAME_WIDTH / 2, 340, 'WARNING', { fontFamily: FONT_FAMILY, fontSize: '44px', color: '#ff5252', fontStyle: 'bold' })
    .setOrigin(0.5);
  this.bossIntroName = this.add
    .text(GAME_WIDTH / 2, 392, '', { fontFamily: FONT_FAMILY, fontSize: '22px', color: '#ffffff', fontStyle: 'bold' })
    .setOrigin(0.5);
  this.bossIntroLayer = this.add
    .container(0, 0, [this.bossIntroOverlay, ...this.bossIntroStripes, this.bossIntroTitle, this.bossIntroName])
    .setDepth(BOSS_INTRO.depth)
    .setVisible(false);
  ```
  - `FONT_FAMILY`는 `../config/constants`에서 import한다(이미 `COLORS`, `GAME_HEIGHT`, `GAME_WIDTH`를 import하는 줄에 추가).
- `spawnBoss(cycle)`: 마지막 줄 `this.hud.flash('WARNING! BOSS');`를 다음으로 교체한다.
  ```ts
  this.startBossIntro(BOSS_NAMES[kind]);
  ```
  - 신규 메서드:
    ```ts
    /** Freeze the world briefly with a WARNING banner; update() resumes it when the time is up. */
    private startBossIntro(name: string): void {
      if (this.bossIntroMs <= 0) return; // disabled (e2e)
      this.bossIntroLeftMs = this.bossIntroMs;
      this.bossIntroSinceMs = 0;
      this.bossIntroName.setText(`BOSS · ${name}`);
      this.bossIntroLayer.setVisible(true);
      this.physics.pause();
      this.cameras.main.flash(120, 255, 40, 40);
      this.updateBossIntro(0);
    }
    ```
- `update(_time, delta)`: 맨 앞 `if (this.run.isOver) return;` 다음에 추가한다. `dt`를 계산하기 전에, 그 아래의 모든 게임 로직보다 앞에 둔다.
  ```ts
  if (this.bossIntroLeftMs > 0) {
    this.updateBossIntro(Math.min(delta, MAX_FRAME_DELTA_MS));
    return; // world frozen: no game time, spawns, firing or input-driven movement
  }
  ```
- 신규 메서드:
  ```ts
  private updateBossIntro(dt: number): void {
    this.bossIntroSinceMs += dt;
    this.bossIntroLeftMs -= dt;
    const f = bossIntroFrame(this.bossIntroSinceMs, this.bossIntroMs);
    if (!f || this.bossIntroLeftMs <= 0) {
      this.bossIntroLeftMs = 0;
      this.bossIntroLayer.setVisible(false);
      this.physics.resume();
      this.cameras.main.shake(250, 0.006);
      return;
    }
    this.bossIntroOverlay.setAlpha(f.overlayAlpha);
    const [top, bottom] = this.bossIntroStripes;
    // top stripe slides in from the left, bottom one from the right
    top.setX(-GAME_WIDTH * (1 - f.stripe));
    bottom.setX(GAME_WIDTH * (1 - f.stripe));
    this.bossIntroTitle.setAlpha(f.textAlpha);
    this.bossIntroName.setAlpha(f.textAlpha);
  }
  ```
  - 멈춘 동안 플레이어 속도는 물리 정지로 고정된다. 재개 후 첫 `updateMovement`가 현재 키 입력으로 속도를 다시 정한다.
- `useUltimate`, `useDash`(arrow field): 첫 줄 가드에 `|| this.bossIntroLeftMs > 0`을 추가한다(멈춘 동안 무시).
  - 예: `if (!this.run || this.run.isOver || this.bossIntroLeftMs > 0 || !canUseUlt(this.run.ultGauge)) return;`
  - `useDash`의 기존 가드 형태에 맞춰 같은 조건을 넣는다.
- `endRun()`: `this.ultWave.clear().setVisible(false);`(T01) 다음에 `this.bossIntroLeftMs = 0; this.bossIntroLayer.setVisible(false);`를 추가한다. 실제로는 멈춘 동안 피격이 없어 도달하지 않지만, 방어용이다.
- import: `../logic/effects`에서 `BOSS_INTRO`, `bossIntroFrame`을 가져온다.

### I03. 테스트 · e2e · 문서
- Related Files:
  - `app/test/logic/effects.test.ts`; modify — `describe('bossIntroFrame')`:
    - `bossIntroFrame(-1)`, `bossIntroFrame(900)`, `bossIntroFrame(NaN)`은 `null`이다.
    - `bossIntroFrame(0)`: overlayAlpha 0, stripe 0, textAlpha 0.
    - `bossIntroFrame(200)`: stripe 1, overlayAlpha 0.45. textAlpha는 floor(200/150)=1이 홀수라 꺼진 쪽이므로 0.25다.
    - `bossIntroFrame(300)`: textAlpha 1(켜진 쪽).
    - `bossIntroFrame(700)`: textAlpha 1(steady 구간).
    - `bossIntroFrame(825)`: overlayAlpha ≈ 0.225(fade-out 중간, `toBeCloseTo`).
    - `bossIntroFrame(100, 0)`은 null이다(길이 0이면 연출 없음).
  - `app/e2e/lib.mjs` :: `start()`; modify — 보너스 드롭을 끄는 evaluate를 다음으로 바꾼다.
    ```js
    // bonus drops are random and the boss intro freezes time: both off by default so timing checks stay deterministic
    await page.evaluate(() => { const s = window.__SKY_GAME__.scene.getScene('Game'); s.run.nextBonusAtMs = Infinity; s.bossIntroMs = 0; });
    ```
  - `app/e2e/effects.mjs`; modify
    - import를 `import { open, OUT, setTime } from './lib.mjs';`로 바꾼다.
    - 파일 끝 `await t.finish()` 앞에 추가한다.
    ```js
    // boss intro: short freeze with a WARNING banner, then the fight resumes
    await isolate();
    await t.game((s) => { s.bossIntroMs = 900; s.run.nextFireAtMs = 1e12; return 1; });
    await setTime(t, 74900, 74800);
    await t.sleep(150);
    const i0 = await t.game((s) => ({ left: s.bossIntroLeftMs, paused: s.physics.world.isPaused, shown: s.bossIntroLayer.visible, name: s.bossIntroName.text, ms: s.run.elapsedMs, boss: !!s.boss }));
    await t.page.screenshot({ path: `${OUT}/effects-boss-intro.png` });
    await t.sleep(200);
    const i1 = await t.game((s) => s.run.elapsedMs);
    t.check('boss intro freezes time with a WARNING banner', i0.boss && i0.left > 0 && i0.paused && i0.shown && i0.name.startsWith('BOSS · ') && i1 === i0.ms, { ...i0, i1 });
    await t.sleep(900);
    const i2 = await t.game((s) => ({ left: s.bossIntroLeftMs, paused: s.physics.world.isPaused, shown: s.bossIntroLayer.visible, ms: s.run.elapsedMs }));
    await t.sleep(200);
    const i3 = await t.game((s) => s.run.elapsedMs);
    t.check('boss intro ends and the game resumes', i2.left === 0 && !i2.paused && !i2.shown && i3 > i2.ms, { ...i2, i3 });
    ```
    - `setTime(t, ms, prevMs)`는 coins.mjs와 같은 방식으로 75초 경계를 넘겨 보스를 소환한다. 실제 시그니처는 `lib.mjs`의 `setTime`을 확인한다.
  - `README.md` :: `## 게임 규칙`의 보스 설명 줄(`grep -n "보스" README.md`로 찾는다); modify — 문장 끝에 ` 등장 시 0.9초간 WARNING 연출과 함께 화면이 멈췄다가 바로 재개됩니다.`를 추가한다.

## Acceptance Criteria
- [ ] 보스 등장 시 0.9초 동안 화면이 멈추고, 어두운 배경 + 빨간 띠 + 깜빡이는 WARNING + `BOSS · 이름`이 보인다(스크린샷 `effects-boss-intro.png` 육안 확인).
- [ ] 연출이 끝나면 흔들림과 함께 바로 재개되고, 보스 등장·전투가 정상 진행된다.
- [ ] 멈춘 동안 R과 Space가 무시되고, 게임 시간(타이머·무적·쿨타임)이 흐르지 않는다.
- [ ] 보스 관련 e2e 스위트가 연출 추가 후에도 PASS한다(연출은 `lib.start()`에서 꺼짐).
- [ ] 게임오버 후 Enter로 재시작하는 스위트(`combat`, `boss-gunship` 끝부분)는 새 `create()`에서 `bossIntroMs`가 900으로 돌아간다. 재시작 뒤 보스를 소환하는 체크가 있으면 그 지점에서 `s.bossIntroMs = 0`을 다시 설정한다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs effects boss-gunship boss-fortress boss-cycle coins combat` — PASS

## Commit Message
```text
feat(boss): freeze briefly with a WARNING banner when a boss arrives

Plan: 2026-12-04-ult-wave-coins-sniper
Phase: P01-ult-wave-coins-sniper
Task: T04-boss-intro

- 0.9s hit-stop: physics and game time pause, dark overlay, sliding red stripes, blinking WARNING and boss name
- resumes with a short shake; ultimate and dash are ignored during the freeze
- e2e disables the intro by default and checks it in the effects suite
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
