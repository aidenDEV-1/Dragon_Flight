# Task: T03 궁극기 용 불꽃 연출

## Status: done

## Goal
R로 궁극기를 쓰면 기체 위치에서 **용 불꽃 그림**(`ult-dragon-flame.png`, 높이 320px)이 솟구쳐 화면 위로 날아가며 사라지게 한다. 기존 파동(3겹·Lv24 금빛 5겹)과 함께 나오고, 궁극기 효과는 그대로다.

## Decision Summary
- **D04(2026-12-05):** 연출만 추가한다. 이미지 1개를 재사용하고 게임 시간으로 계산한다(파동과 같은 패턴, 일시정지하면 멈춤).
- **움직임 (0.9초):** 시작 크기 ×0.45, 끝 크기 ×1.0 / 시작 y = 기체 y, 끝 y = 기체 y − 700 / alpha 1 → 0 / ease-out quad / ADD 블렌드, depth 49(파동 50 바로 아래).
- **선행 조건:** T01(`app/public/assets/sprites/ult-dragon-flame.png` 생성).

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/effects.ts` :: `ULT_FLAME`, `ultFlameFrame`; modify
#### Details
- ```ts
  export const ULT_FLAME = { durationMs: 900, riseY: 700, startScale: 0.45, endScale: 1, depth: 49 } as const;

  /** ms since the ultimate → flame offset/scale/alpha; null outside the 0.9s window. */
  export function ultFlameFrame(sinceMs: number): { dy: number; scale: number; alpha: number } | null {
    if (!(sinceMs >= 0) || sinceMs >= ULT_FLAME.durationMs) return null;
    const s = sinceMs / ULT_FLAME.durationMs;
    const eased = 1 - (1 - s) * (1 - s);
    return { dy: -ULT_FLAME.riseY * eased, scale: ULT_FLAME.startScale + (ULT_FLAME.endScale - ULT_FLAME.startScale) * eased, alpha: 1 - s };
  }
  ```

### I02. 로드 · GameScene
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.UltFlame = 'ult-dragon-flame'`; modify
  - `app/src/scenes/BootScene.ts` :: `preload`; modify — `this.load.image(TextureKeys.UltFlame, 'assets/sprites/ult-dragon-flame.png');`
  - `app/src/scenes/GameScene.ts` :: 필드 `ultFlame`, `create`, `drawUltWave`, `endRun`; modify
#### Details
- 필드: `/** ultimate dragon flame, driven by the same clock as the shockwave */ private ultFlame!: Phaser.GameObjects.Image;`
- `create()`(`this.ultWave = ...` 다음): `this.ultFlame = this.add.image(0, 0, TextureKeys.UltFlame).setBlendMode(Phaser.BlendModes.ADD).setDepth(ULT_FLAME.depth).setVisible(false);`
- `drawUltWave()` 맨 앞(링 계산 앞)에 추가한다.
  ```ts
  const flame = ultFlameFrame(this.run.elapsedMs - this.ultWaveAtMs);
  if (flame) this.ultFlame.setVisible(true).setPosition(this.ultWaveX, this.ultWaveY + flame.dy).setScale(flame.scale).setAlpha(flame.alpha);
  else if (this.ultFlame.visible) this.ultFlame.setVisible(false);
  ```
  - `ultWaveAtMs`, `ultWaveX/Y`는 `useUltimate`에서 이미 설정한다(시작 위치 = 사용 순간의 기체 위치).
- `endRun()`: `this.ultWave.clear().setVisible(false);` 다음에 `this.ultFlame.setVisible(false);`

### I03. 테스트 · e2e
- Related Files:
  - `app/test/logic/effects.test.ts`; modify — `describe('ultFlameFrame')`:
    - `(−1)`, `(900)`, `(NaN)` → null
    - `(0)` → `{ dy: 0, scale: 0.45, alpha: 1 }`
    - `(450)`: dy ≈ −525, scale ≈ 0.8625, alpha 0.5(`toBeCloseTo`)
  - `app/e2e/ultimate.mjs`; modify — 기존 `ultimate shockwave spreads then fades` 체크의 `wave` 객체에 `flame: s.ultFlame.visible, flameY: Math.round(s.ultFlame.y - s.ultWaveY)`를 추가한다.
    - 조건에 `&& wave.flame && wave.flameY < -100`(위로 올라가는 중)을 더한다.
    - `waveGone` 확인 시 `s.ultFlame.visible === false`도 함께 본다.
    - 스크린샷 `ultimate-wave.png`에 용 불꽃이 함께 찍힌다(육안 확인).

## Acceptance Criteria
- [ ] 궁극기를 쓰면 기체에서 보라 용 불꽃이 솟구쳐 0.9초 동안 위로 올라가며 사라진다.
- [ ] 효과(전멸, 보스 피해, 무적, 진화 효과)는 그대로다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs ultimate` — PASS

## Commit Message
```text
feat(ultimate): a violet dragon flame rises from the ship with the shockwave

Plan: 2026-12-07-dragon-integration
Phase: P01-dragon-integration
Task: T03-ult-dragon-flame

- one additive image driven by game time: rises 700px, grows 0.45x -> 1x and fades over 0.9s
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: c7cc740
