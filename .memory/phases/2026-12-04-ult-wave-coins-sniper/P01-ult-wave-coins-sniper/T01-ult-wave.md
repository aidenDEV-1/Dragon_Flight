# Task: T01 궁극기 3겹 파동 연출

## Status: done

## Goal
R로 궁극기를 쓰면 기체 위치에서 링 3개(흰색 → 청록 → 금색)가 약 1.1초에 걸쳐 화면 전체로 퍼지게 한다. 지금은 0.3초 흰 섬광으로 끝나서 "너무 잠깐 반짝인다."

게임 효과(즉시 전멸, 보스 10%, 1.5초 무적)는 바꾸지 않는다.

## Decision Summary
- **D01 링 규칙:**
  - 링 시작 지연: 0 / 120 / 240ms
  - 각 링: 900ms 동안 반지름 0→950px(ease-out quad), 두께 14→4px, alpha 0.9→0
  - 중심: 사용 순간의 기체 위치(고정, 기체를 따라가지 않음)
- **그리기 방식:** Graphics 1개(ADD 블렌드, depth 50)에 매 프레임 다시 그린다. 계산은 `run.elapsedMs` 기준이라 일시정지하면 멈춘다. tween은 쓰지 않는다. 발사 섬광(`muzzleFlashFrame`)과 같은 "순수 프레임 함수" 패턴이다.
- **카메라:** `flash(300, 255,255,255)` → `flash(150, 255,255,255)`로 줄이고 `shake(200, 0.004)`를 더한다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/effects.ts` :: `ULT_WAVE`, `UltRing`, `ultWaveRings`; modify (기존 `MUZZLE_FLASH`, `HIT_SPARK` 아래에 추가. Phaser import 금지)
#### Details
- ```ts
  export const ULT_WAVE = {
    ringDelaysMs: [0, 120, 240],
    ringColors: [0xffffff, 0x80deea, 0xffd54f],
    ringDurationMs: 900,
    /** covers the 480x800 screen from the bottom edge to the far top corner (≈933) */
    maxRadiusPx: 950,
    startWidthPx: 14,
    endWidthPx: 4,
    startAlpha: 0.9,
    depth: 50,
  } as const;

  export interface UltRing {
    radius: number;
    lineWidth: number;
    alpha: number;
    color: number;
  }

  /** ms since the ultimate → rings visible this frame (empty array when none). */
  export function ultWaveRings(sinceMs: number): UltRing[];
  ```
- 구현:
  ```ts
  const rings: UltRing[] = [];
  if (!(sinceMs >= 0)) return rings; // NaN / negative / -Infinity origin
  ULT_WAVE.ringDelaysMs.forEach((delay, i) => {
    const s = (sinceMs - delay) / ULT_WAVE.ringDurationMs;
    if (s < 0 || s >= 1) return;
    const eased = 1 - (1 - s) * (1 - s);
    rings.push({
      radius: eased * ULT_WAVE.maxRadiusPx,
      lineWidth: ULT_WAVE.startWidthPx + (ULT_WAVE.endWidthPx - ULT_WAVE.startWidthPx) * s,
      alpha: ULT_WAVE.startAlpha * (1 - s),
      color: ULT_WAVE.ringColors[i],
    });
  });
  return rings;
  ```
  - `sinceMs = Infinity`(아직 안 씀)이면 모든 링이 `s ≥ 1`이 되어 빈 배열을 반환한다.

### I02. GameScene
- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드 `ultWave`, `ultWaveAtMs`, `ultWaveX`, `ultWaveY`, `create`, `update`, `useUltimate`, `drawUltWave`(신규), `endRun`; modify
#### Details
- 필드(초기화 없이 선언하고 create에서 리셋하는 관례를 따른다):
  ```ts
  /** ultimate shockwave rings, redrawn each frame from game time */
  private ultWave!: Phaser.GameObjects.Graphics;
  private ultWaveAtMs!: number;
  private ultWaveX!: number;
  private ultWaveY!: number;
  ```
- `create()`: `this.muzzleFlashAtMs = -Infinity;` 다음 줄에
  ```ts
  this.ultWave = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setDepth(ULT_WAVE.depth).setVisible(false);
  this.ultWaveAtMs = -Infinity;
  this.ultWaveX = 0;
  this.ultWaveY = 0;
  ```
- `useUltimate`(arrow field): 효과 로직(처치 루프, 보스 피해, 무적)은 그대로 두고, 끝부분만 바꾼다.
  - 기존:
    ```ts
    this.cameras.main.flash(300, 255, 255, 255);
    this.hud.flash('ULTIMATE!');
    ```
  - 교체:
    ```ts
    this.ultWaveAtMs = now;
    this.ultWaveX = this.player.x;
    this.ultWaveY = this.player.y;
    this.cameras.main.flash(150, 255, 255, 255);
    this.cameras.main.shake(200, 0.004);
    this.hud.flash('ULTIMATE!');
    ```
  - `now`는 함수 앞부분에 이미 `const now = this.run.elapsedMs;`로 있다.
- 신규 메서드:
  ```ts
  private drawUltWave(): void {
    const rings = ultWaveRings(this.run.elapsedMs - this.ultWaveAtMs);
    if (rings.length === 0) {
      if (this.ultWave.visible) this.ultWave.clear().setVisible(false);
      return;
    }
    this.ultWave.clear().setVisible(true);
    for (const r of rings) {
      this.ultWave.lineStyle(r.lineWidth, r.color, r.alpha);
      this.ultWave.strokeCircle(this.ultWaveX, this.ultWaveY, r.radius);
    }
  }
  ```
  - `elapsedMs - (-Infinity) = Infinity`이므로 쓰기 전에는 링이 없다.
- `update()`: `this.updateMuzzleFlash();` 바로 다음 줄에 `this.drawUltWave();`를 추가한다.
- `endRun()`: `this.muzzleFlash.setVisible(false);` 다음 줄에 `this.ultWave.clear().setVisible(false);`를 추가한다. `update`가 멈춘 뒤 링이 화면에 얼어붙지 않게 하기 위해서다.
- import: `../logic/effects`에서 `ULT_WAVE`, `ultWaveRings`를 추가로 가져온다.

### I03. 테스트
- Related Files:
  - `app/test/logic/effects.test.ts`; modify — `describe('ultWaveRings')` 추가(import 추가):
    - `ultWaveRings(-1)`, `ultWaveRings(Infinity)`, `ultWaveRings(NaN)`은 모두 `[]`다.
    - `ultWaveRings(0)`: 링 1개, radius 0, lineWidth 14, alpha 0.9, color 0xffffff.
    - `ultWaveRings(300)`: 링 3개. radius가 내림차순(먼저 나온 링이 더 크다)이다.
    - `ultWaveRings(450)` 첫 링: s = 0.5 → radius ≈ 712.5(`toBeCloseTo(712.5)`), lineWidth 9, alpha 0.45.
    - `ultWaveRings(1140)` → `[]`(마지막 링 240 + 900 = 1140에서 끝남).
    - 모든 시점에서 radius ≤ 950이다.
  - `app/e2e/ultimate.mjs`; modify — `t.check('gauge reset, ~1.5s invincible', ...)` 다음 줄에 추가한다. 이 시점은 R을 누르고 약 50ms 뒤다.
    ```js
    // shockwave: rings spread from the cast point and are gone after ~1.2s
    await t.sleep(250);
    const wave = await t.game((s) => ({ visible: s.ultWave.visible, since: Math.round(s.run.elapsedMs - s.ultWaveAtMs), dx: Math.round(s.ultWaveX - s.player.x) }));
    await t.page.screenshot({ path: `${OUT}/ultimate-wave.png` });
    await t.sleep(1100);
    const waveGone = await t.game((s) => s.ultWave.visible);
    t.check('ultimate shockwave spreads then fades', wave.visible && wave.since > 200 && wave.since < 600 && waveGone === false, { wave, waveGone });
    ```

## Acceptance Criteria
- [ ] R로 궁극기를 쓰면 흰색·청록·금색 링이 기체에서 퍼져 약 1.1초 뒤 사라진다(스크린샷 `ultimate-wave.png` 육안 확인).
- [ ] 적 전멸, 보스 10%, 무적 체크(ultimate, boss-gunship, combat)가 그대로 PASS한다.
- [ ] 일시정지 중에는 링이 멈추고, 게임오버 시 지워진다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs ultimate boss-gunship mines` — PASS

## Commit Message
```text
feat(ultimate): spread a three-ring shockwave from the ship

Plan: 2026-12-04-ult-wave-coins-sniper
Phase: P01-ult-wave-coins-sniper
Task: T01-ult-wave

- white/cyan/gold rings grow to 950px over ~1.1s, drawn from game time
- shorter camera flash plus a light shake; kill, boss damage and invincibility unchanged
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 7611b34
