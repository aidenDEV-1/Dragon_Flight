# Task: T02 Lv9+ 발사 섬광 (muzzle flash)

## Status: done

## Goal
초승달 단계(Lv9~21)에서 탄을 쏠 때마다 기체 바로 앞에 75ms짜리 섬광이 번쩍이게 한다.
- 색은 해당 레벨의 초승달 색이다.
- 폭은 줄 수에 비례한다(1줄 22px → 5줄 62px).
- Lv1~8 볼트와 펫 유도탄에는 섬광이 없다.

목적은 강화 단계에 들어선 것이 발사할 때마다 느껴지게 하는 것이다.

## Decision Summary
- D08: 이미지 1개를 재사용하고 tween은 쓰지 않는다. 섬광 상태는 게임 시간 `run.elapsedMs`로 계산하므로 일시정지하면 멈춘다.
  - 계산식: alpha 0.9→0, 세로 배율 0.6→1.1, 75ms
  - 위치: 기체를 따라 `player.y - 20`
  - 그리기: ADD 블렌드, depth 11
- 선행 조건: T01 완료. `app/src/config/crescent.ts`의 `CRESCENT_STYLES`와 `isCrescentLook`이 있어야 한다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/effects.ts` :: `MUZZLE_FLASH`, `muzzleFlashWidthPx`, `muzzleFlashFrame`; new (Phaser·texture key import 금지)
  - `app/src/logic/weapon.ts` :: `LINE_SPACING_PX`; read-only (import)
#### Details
- ```ts
  // Pure rules: must not import phaser.
  import { LINE_SPACING_PX } from './weapon';

  export const MUZZLE_FLASH = {
    durationMs: 75,
    startAlpha: 0.9,
    startScaleY: 0.6,
    endScaleY: 1.1,
    /** 1줄일 때 폭. 초승달 14px + 좌우 4px */
    baseWidthPx: 22,
    /** 기체 중심 기준 y 오프셋(위쪽이 음수) */
    offsetY: -20,
    textureWidth: 32,
    textureHeight: 16,
  } as const;

  /** 줄 수(≥1로 보정)에 맞춘 섬광 폭: (lines-1)*LINE_SPACING_PX + baseWidthPx */
  export function muzzleFlashWidthPx(lines: number): number;

  /** 발사 후 경과 ms → 이번 프레임의 alpha/scaleY. sinceMs < 0 이거나 ≥ durationMs 면 null(숨김). */
  export function muzzleFlashFrame(sinceMs: number): { alpha: number; scaleY: number } | null;
  // t = sinceMs / durationMs; alpha = startAlpha * (1 - t); scaleY = startScaleY + (endScaleY - startScaleY) * t
  ```
- `muzzleFlashWidthPx`: `Math.max(1, Math.trunc(lines))`로 보정한다(NaN이면 1). 결과: 1→22, 2→32, 5→62.

### I02. 텍스처
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.MuzzleFlash = 'fx-muzzle-flash'`; modify
  - `app/src/scenes/BootScene.ts` :: `TEXTURES`; modify
#### Details
- `TEXTURES`에 추가한다(크기는 `MUZZLE_FLASH.textureWidth/Height`, 즉 32×16). 흰색으로 그려 두고 GameScene에서 tint한다.
  ```ts
  {
    key: TextureKeys.MuzzleFlash,
    width: 32,
    height: 16,
    draw: (g) => {
      g.fillStyle(0xffffff, 0.25);
      g.fillEllipse(16, 8, 32, 16);
      g.fillStyle(0xffffff, 0.5);
      g.fillEllipse(16, 8, 22, 10);
      g.fillStyle(0xffffff, 1);
      g.fillEllipse(16, 8, 10, 5);
    },
  },
  ```

### I03. GameScene
- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드 `muzzleFlash`, `muzzleFlashAtMs`, `create`, `update`, `fireWeapon`, `updateMuzzleFlash`(신규), `endRun`; modify
#### Details
- 필드(초기화 없이 선언하고 create에서 리셋하는 관례를 따른다):
  ```ts
  /** reused for every Lv9+ shot; driven by game time in updateMuzzleFlash */
  private muzzleFlash!: Phaser.GameObjects.Image;
  private muzzleFlashAtMs!: number;
  ```
- `create()`: `this.pet = ...` 다음 줄에
  ```ts
  this.muzzleFlash = this.add.image(0, 0, TextureKeys.MuzzleFlash).setBlendMode(Phaser.BlendModes.ADD).setDepth(11).setVisible(false);
  this.muzzleFlashAtMs = -Infinity;
  ```
- `fireWeapon()`: `const texture = ...` 다음, **for 루프보다 먼저**(루프는 풀이 비면 `return`하므로 뒤에 두면 섬광이 빠질 수 있다)
  ```ts
  if (isCrescentLook(spec.look)) {
    this.muzzleFlashAtMs = this.run.elapsedMs;
    this.muzzleFlash.setTint(CRESCENT_STYLES[spec.look].color);
    this.muzzleFlash.scaleX = muzzleFlashWidthPx(spec.shots.length) / MUZZLE_FLASH.textureWidth;
  }
  ```
- 신규 메서드:
  ```ts
  private updateMuzzleFlash(): void {
    const f = muzzleFlashFrame(this.run.elapsedMs - this.muzzleFlashAtMs);
    if (!f) {
      this.muzzleFlash.setVisible(false);
      return;
    }
    this.muzzleFlash
      .setVisible(true)
      .setPosition(this.player.x, this.player.y + MUZZLE_FLASH.offsetY)
      .setAlpha(f.alpha);
    this.muzzleFlash.scaleY = f.scaleY;
  }
  ```
  - `-Infinity`이면 `elapsedMs - (-Infinity) = Infinity ≥ durationMs`가 되어 null이 반환되고 섬광은 숨겨진다.
- `update()`: `this.updatePet(dt);` 바로 다음에 `this.updateMuzzleFlash();`를 호출한다. 같은 프레임에 쏜 섬광이 이동 후 위치에 바로 보이게 하기 위해서다.
- `endRun()`: 첫 줄 근처에 `this.muzzleFlash.setVisible(false);`를 추가한다. 게임오버 후 `update`가 조기 반환되므로, 이 처리가 없으면 섬광이 멈춘 채 남는다.
- import: `import { MUZZLE_FLASH, muzzleFlashFrame, muzzleFlashWidthPx } from '../logic/effects';`, `CRESCENT_STYLES`(T01의 `isCrescentLook` import에 추가).

### I04. 테스트
- Related Files:
  - `app/test/logic/effects.test.ts`; new
    - `muzzleFlashWidthPx`: 1→22, 2→32, 5→62, 0→22, NaN→22.
    - `muzzleFlashFrame`:
      - `(0)` → `{alpha: 0.9, scaleY: 0.6}`
      - `(37.5)`의 alpha ≈ 0.45, scaleY ≈ 0.85 (`toBeCloseTo`)
      - `(75)` → null, `(-1)` → null, `(Infinity)` → null
  - `app/e2e/effects.mjs`; modify — T01의 `bolt hitbox reset` 체크 다음, `await t.finish()` 앞에 추가:
    ```js
    // muzzle flash: none for bolts, Lv9 one-line width, Lv13 five-line width, fades within 75ms
    const flashAfterFire = async (lv) => {
      await t.game((s, lv) => { s.run.powerLevel = lv; s.muzzleFlashAtMs = -Infinity; s.run.nextFireAtMs = 0; return 1; }, lv);
      await t.sleep(20);
      return t.game((s) => ({ visible: s.muzzleFlash.visible, w: Math.round(s.muzzleFlash.displayWidth), alpha: s.muzzleFlash.alpha, tint: s.muzzleFlash.tintTopLeft, dy: Math.round(s.muzzleFlash.y - s.player.y) }));
    };
    const f5 = await flashAfterFire(5);
    t.check('no muzzle flash for bolts (Lv5)', !f5.visible, f5);
    const f9 = await flashAfterFire(9);
    t.check('Lv9 muzzle flash: orange, 22px, in front of the ship', f9.visible && f9.w === 22 && f9.alpha > 0 && f9.tint === 0xff9800 && f9.dy === -20, f9);
    const f13 = await flashAfterFire(13);
    await t.page.screenshot({ path: `${OUT}/effects-muzzle-lv13.png` });
    t.check('Lv13 muzzle flash spans 5 lines (62px)', f13.visible && f13.w === 62, f13);
    await t.game((s) => { s.run.nextFireAtMs = 1e12; return 1; });
    await t.sleep(150);
    const gone = await t.game((s) => s.muzzleFlash.visible);
    t.check('muzzle flash fades when firing stops', gone === false, gone);
    ```
    - `tintTopLeft`는 Phaser 3.90 Image의 tint 조회 속성이다. tint는 `0xRRGGBB` 정수다.
    - 20ms 대기 중에 다음 발사가 일어날 수 있지만 같은 레벨이면 값이 같으므로 결과에 영향이 없다.

## Acceptance Criteria
- [ ] Lv9 이상에서 쏠 때마다 기체 앞(-20px)에 초승달 색 섬광이 번쩍이고 75ms 안에 사라진다.
- [ ] 섬광 폭이 1줄 22px, 5줄 62px이다.
- [ ] Lv1~8과 펫 유도탄에서는 섬광이 없다.
- [ ] 일시정지 중에는 섬광이 진행되지 않는다(게임 시간 기준). 게임오버 시 숨겨진다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs effects weapon-powerups` — PASS, Lv21 fps 최소 ≥ 55 유지
- 스크린샷 `app/e2e/out/effects-muzzle-lv13.png` 육안 확인

## Commit Message
```text
feat(fx): flash the muzzle on every crescent-level shot

Plan: 2026-12-04-crescent-visual
Phase: P01-crescent-visual
Task: T02-muzzle-flash

- one reused additive image, 75ms game-time fade, width follows line count
- tinted with the level's crescent color; bolts and pet missiles have none
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
