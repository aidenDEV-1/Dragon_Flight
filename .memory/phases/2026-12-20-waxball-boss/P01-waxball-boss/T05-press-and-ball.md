# Task: T05 양면 압착파 · 튕기며 커지는 왁뿌볼 + 전체 검증

## Status: done

## Goal
왁뿌볼의 나머지 두 공격을 넣는다.
- **양면 압착파**: 보스가 1.1초 동안 납작해진다. 위험 구역이 분홍으로 비친 뒤, 왁스 파도 두 개가 차례로 내려온다. 첫 파도는 왼쪽(x 242), 다음 파도는 오른쪽(x 478)에 통로가 있다.
- **튕기며 커지는 왁뿌볼**: 완전한 왁뿌볼(100% 그림)이 플레이어 쪽 아래 대각선으로 한 발 날아간다. 좌우 벽에서 튕길 때마다 커지고, 날아가는 동안에도 조금씩 커진다. 아래로 빠지면 사라진다. 한 번에 P2는 1개, FINAL은 2개까지다.

그다음 전체 검증과 FINAL 페이즈 fps를 확인한다.

## Decision Summary
- [D05, D06](../../../decisions/2026-12-20-waxball-boss.md).
- **파도**:
  - `wax-wave.png`(600×132 텍스처)를 구간 폭에 맞춰 늘린다(`setDisplaySize(폭, 66)`).
  - 판정은 그림 높이의 가운데 60%(world 약 40px) 띠다. 닿아도 사라지지 않는다.
  - 예고는 WaxShots가 그리는 반투명 분홍 사각형이다(`warnColor 0xffbfd3`, alpha 0.1).
- **공**:
  - 위치·반지름은 T02의 `ballStep`으로 매 프레임 계산해 `setPosition`한다(velocity 0).
  - 그림은 `WAX_FRAME_KEYS[0]`(없으면 `BossW`), 424 텍스처다. scale = r / 212. 원 판정 `setCircle(212)`에 scale이 곱해져 반지름이 r이 된다.

## Implementation

### I01. WaxShots 확장 (`app/src/entities/waxShots.ts`)
- Related Files: `entities/waxShots.ts` :: `WaxShotData`, `WaxShots` — modify. `logic/waxball.ts` :: `ballStep`, `WAXBALL` — read-only.
- import 추가: `GAME_HEIGHT` from `'../config/constants'`, `WAX_FRAME_KEYS` from `'../config/keys'`, `ballStep, type WaxBall` from `'../logic/waxball'`.
- `WaxShotData`에 `ball?: WaxBall;`를 추가한다.
- 상수: `const WAVE_TEX = { w: 600, h: 132 }; // wax-wave.png`, `const BALL_TEX_HALF = WAXBALL.textureSize / 2; // waxball-1 / boss-w are 424x424`
- 필드·생성자:
  ```ts
  private warns: { segs: [number, number][]; fromY: number; fromMs: number; untilMs: number; alive?: () => boolean }[] = [];
  private readonly warnG: Phaser.GameObjects.Graphics;
  private readonly ballKey: string;
  // constructor:
  this.warnG = scene.add.graphics().setDepth(WAX_DEPTH - 1);
  this.ballKey = scene.textures.exists(WAX_FRAME_KEYS[0]) ? WAX_FRAME_KEYS[0] : TextureKeys.BossW;
  ```
- 메서드:
  ```ts
  /** pink danger boxes from fromY down, shown from fromMs until untilMs (the wave comes at untilMs) */
  warnPress(segs: [number, number][], fromY: number, fromMs: number, untilMs: number, alive?: () => boolean): void {
    this.warns.push({ segs, fromY, fromMs, untilMs, alive });
  }

  /** e2e: danger boxes on screen now */
  warnCount(nowMs: number): number {
    return this.warns.filter((w) => nowMs >= w.fromMs && nowMs < w.untilMs).length;
  }

  /** one wax wave: a piece per segment, coming down; it does not stop at the player */
  sendWave(segs: [number, number][], y: number, speed: number): void {
    const P = WAXBALL.press;
    for (const [l, r] of segs) {
      const s = this.take((l + r) / 2, y, TextureKeys.WaxWave, { kind: 'wave', spin: 0 });
      if (!s) continue;
      s.setDisplaySize(r - l, P.height);
      s.body!.setSize(WAVE_TEX.w, WAVE_TEX.h * 0.6, true); // texture px: the middle 60% of its height
      s.setVelocity(0, speed);
    }
  }

  /** the bouncing waxball: starts small, grows in flight and at each wall */
  launchBall(x: number, y: number, vx: number, vy: number, r: number): Sprite | null {
    const s = this.take(x, y, this.ballKey, { kind: 'ball', spin: WAXBALL.ball.spinRadPerS * (vx < 0 ? -1 : 1), ball: { x, y, vx, vy, r } });
    if (!s) return null;
    s.setScale(r / BALL_TEX_HALF);
    s.setCircle(BALL_TEX_HALF, 0, 0);
    return s;
  }
  ```
- `update()` 변경:
  - 루프 안: `else if (d.kind === 'ball') this.updateBall(s, d, dtMs);`
  - 루프 뒤에 예고를 그린다:
    ```ts
    this.warns = this.warns.filter((w) => nowMs < w.untilMs && (w.alive?.() ?? true));
    this.warnG.clear();
    for (const w of this.warns) {
      if (nowMs < w.fromMs) continue;
      this.warnG.fillStyle(WAXBALL.press.warnColor, WAXBALL.press.warnAlpha);
      for (const [l, r] of w.segs) this.warnG.fillRect(l, w.fromY, r - l, GAME_HEIGHT - w.fromY);
    }
    ```
  - 새 메서드:
    ```ts
    private updateBall(s: Sprite, d: WaxShotData, dtMs: number): void {
      const { ball } = ballStep(d.ball!, dtMs);
      d.ball = ball;
      s.setPosition(ball.x, ball.y).setScale(ball.r / BALL_TEX_HALF);
      s.rotation += d.spin * (dtMs / 1000);
      if (ball.y - ball.r > GAME_HEIGHT) s.disableBody(true, true);
    }
    ```
- `clear()`에 `this.warns = []; this.warnG.clear();`를 추가한다.

#### 함정
- **`take()`가 scale을 0.5로 되돌린다.** 파도는 `setDisplaySize`로, 공은 `setScale(r/212)`로 그 **뒤에** 다시 정한다.
- **파도 body는 텍스처 px로 `setSize`한다.** `setDisplaySize`가 정한 scale이 곱해진다. `center=true`로 가운데에 맞춘다.
- **공 판정 원**: `setCircle(212, 0, 0)`이다(424 텍스처 전체가 원). scale이 바뀌면 Arcade가 다음 단계에서 반지름을 다시 잰다.
- **공은 `d.ball`을 매 프레임 바꾼다.** data 객체를 같은 참조로 고치므로 `setData`를 다시 부를 필요는 없다.

### I02. 보스 공격 (`app/src/entities/bossW.ts`)
- Related Files: `entities/bossW.ts` :: `startWaxAttack`, `pressWaves`(new), `bouncingBall`(new) — modify
- import 추가: `ballLaunch, pressSegments`.
- `startWaxAttack`:
  ```ts
  if (kind === 'fan') shellFan(world, boss);
  else if (kind === 'capsule') waxCapsules(world, boss);
  else if (kind === 'press') pressWaves(world, boss);
  else bouncingBall(world, boss);
  ```
- 새 함수:
  ```ts
  /** the boss flattens; two waves, the first with a gap on the left, the next on the right, each warned in pink */
  function pressWaves(world: World, boss: Boss): void {
    const P = WAXBALL.press;
    const phase = boss.health.phase;
    const now = world.now();
    boss.pressAtMs = now; // Boss.syncWax squashes the drawing (pressSquash)
    const y = boss.sprite.y + P.startDy;
    const alive = () => boss.alive;
    P.gaps.forEach((gapX, j) => {
      const at = now + P.firstAtMs + j * P.waveGapMs;
      const segs = pressSegments(gapX, P.gapHalf[phase]);
      world.wax.warnPress(segs, y, at - P.warnMs, at, alive);
      world.wax.at(at, () => world.wax.sendWave(segs, y, P.speed[phase]), alive);
    });
  }

  /** one diagonal shot toward the player's side; it bounces off the side walls and grows */
  function bouncingBall(world: World, boss: Boss): void {
    const B = WAXBALL.ball;
    if (world.wax.count('ball') >= B.maxAlive[boss.health.phase]) return;
    const s = boss.sprite;
    const v = ballLaunch(s.x, world.player.x);
    world.wax.launchBall(s.x, s.y + boss.mouthOffsetY, v.vx, v.vy, B.radius0);
  }
  ```

### I03. e2e (`app/e2e/boss-waxball.mjs`에 추가)
- Related Files: `app/e2e/boss-waxball.mjs` — modify
- 체크 4(50%, 이제 P2) 다음, 체크 5(죽음) 앞에 추가한다:
  1. **압착파**:
     - `s.waxShots.clear(); s.boss.waxIndex = 2; s.boss.timers.waxNext = s.run.elapsedMs;`(P2 순서의 2번 = press).
     - 300ms 뒤 `'press: the boss flattens and the danger zones light up'`:
       - `boss.pressAtMs !== null`
       - waxImages[0]의 `scaleX/scaleY`가 압착 전에 잰 값보다 1.1배 이상 크다(압착 전 값은 이 단계를 시작하기 직전에 잰다)
       - `s.waxShots.warnCount(s.run.elapsedMs) === 1`
     - 950ms 더(누적 1250) → `'the first wave comes down in two pieces, the gap on the left'`:
       - wave 2개
       - x가 각각 ≈ 83.5, ≈ 518.5(±2)
       - 폭 ≈ 167, ≈ 403(`displayWidth` ±2)
       - 스크린샷 `waxball-press.png`
  2. **파도 피해**:
     - `s.waxShots.clear()` 후 무적을 끈다(`invincibleUntilMs: 0, shield: false`). 플레이어를 (100, 650)에 둔다.
     - `s.waxShots.sendWave([[0, 300]], 610, 220)` → 300ms.
     - `'a wave hurts and keeps going'`: hp 1 감소, wave 1 활성.
  3. **틈으로 피하기**:
     - `s.waxShots.clear()`. 무적을 끄고 hp를 기억한다(hit i-frame이 끝나도록 `invincibleUntilMs: 0`). 플레이어를 (242, 650)에 둔다.
     - `s.waxShots.sendWave([[0, 167], [317, 720]], 610, 220)` → 400ms.
     - `'standing in the gap is safe'`: hp 그대로.
     - 그 뒤 무적 `1e12`로 되돌리고 clear.
  4. **공**:
     - 플레이어를 (120, 650)에 둔다(보스 왼쪽). `s.waxShots.clear(); s.boss.waxIndex = 3; s.boss.timers.waxNext = s.run.elapsedMs;` → 150ms.
     - `'ball: one complete waxball flies down-left toward the player'`:
       - ball 1, vx < 0, vy > 0
       - 텍스처가 'boss-waxball-1' 또는 'boss-w'
       - `displayWidth`가 28~34
     - 바로 `waxIndex = 3, timers.waxNext = now`로 한 번 더 시키고 50ms 뒤 `'P2 keeps one ball at a time'`: ball 1.
     - 공을 왼쪽 벽 옆으로 옮긴다: `const b = s.waxShots.group.getChildren().find((x) => x.active && x.getData('wax').kind === 'ball'); const d = b.getData('wax'); d.ball = { ...d.ball, x: d.ball.r + 2 };` → 100ms.
     - `'it bounces off the wall and grows'`: `d.ball.vx > 0`, `d.ball.r > 14 * 1.25`. 스크린샷 `waxball-ball.png`.
  5. **FINAL fps**:
     - `s.waxShots.clear()`. `s.boss.health = { ...s.boss.health, hp: s.boss.health.maxHp * 0.2, phase: 'P2', invulnUntilMs: 0 }; s.onBossDamaged(s.boss.hit(1, s.run.elapsedMs));`로 FINAL에 들어간다.
     - 8초 동안 매초 `loop.actualFps`를 읽는다.
     - `'FINAL waxball fps'`: 최소 ≥ 55.
     - 스크린샷 `waxball-final.png`.
- 체크 5(죽음)의 기존 내용은 그대로 둔다.

### I04. 문서
- Related Files: `README.md`(저장소 루트) — modify(보스 설명이 있으면)
- 루트 README에 보스 설명(포격함·요새)이 있으면 순서를 "1차 포격함(용) → 2차 왁뿌볼 → 3차 요새(용)"로 고친다. 왁뿌볼 공격 4종은 한 줄씩 적는다. 보스 설명이 없으면 건너뛴다.

## Acceptance Criteria
- [ ] 압착파: 보스가 납작해지고, 분홍 예고 뒤에 왼쪽 통로 파도 → 오른쪽 통로 파도가 내려온다. 통로 안은 안전하고, 파도에 닿으면 피해를 받는다.
- [ ] 공: 완전한 왁뿌볼이 대각선으로 날아가 좌우 벽에서 튕기며 커진다. P2는 1개, FINAL은 2개까지.
- [ ] FINAL에서 fps 55 이상.
- [ ] 전체 e2e 통과(무작위 의존 체크는 단독 재실행으로 확인).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run && npm run build` — 통과.
- `node app/e2e/run-all.mjs boss-waxball`, 이어서 `node app/e2e/run-all.mjs` 전체.
- 결과 이미지:
  - `waxball-press`, `waxball-ball`, `waxball-final` 3장을 가로로 붙인다. 각 칸 아래에 이름(압착파 / 튕기는 공 / FINAL)을 적는다.
  - 파일: `design-assets/waxball-t05.png`. `open`.
  - 게임을 직접 켜서 2차 보스까지 가 보는 것은 사용자에게 권한다(손맛·난이도는 테스트가 판단하지 못함).

## Commit Message
```text
feat(boss): waxball two-sided press and the bouncing, growing ball

Plan: 2026-12-20-waxball-boss
Phase: P01-waxball-boss
Task: T05-press-and-ball

- Press: the boss flattens, pink danger zones, then two wax waves with the
  gap on the left, then on the right
- A complete waxball flies diagonally toward the player's side, bounces off
  the side walls and grows (one at a time in P2, two in FINAL)
```

## 실행 중 바뀐 점
- e2e의 파도 피해·틈 체크 동안 `timers.waxNext = 1e12`로 공격을 멈췄다(압착파가 예약한 다음 공격이 끼어들지 않게).
- README: 보스 설명을 3종(포격함 → 왁뿌볼 → 요새)과 체력 350/525/600으로 고쳤다. 패턴 파일 표와 e2e 묶음 목록에 왁뿌볼을 넣었다.
- 전체 e2e에서 `combat`의 "2 unlock schedule"이 한 번 실패했다(125초 구간에서 지뢰가 우연히 안 나옴). 단독 2회 통과.
- FINAL fps: 8초 동안 최소 60.

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
