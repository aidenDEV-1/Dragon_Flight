# Task: T04 아이템 드롭 보정: 2차 보스 전 ULT 1개 보장 · 난이도 4.0+ 드롭 증가

## Status: done

## Goal
- **ULT 보장:** 1차 보스 처치 20초 뒤(2차 보스 20초 전)까지 이번 판에 ULT 아이템이 한 번도 떨어지지 않았다면, 그때 화면 위에서 ULT 아이템 1개가 떨어진다. 사용자 요청: "2차 보스 전에 최소 궁극기 아이템 1개는 무조건 나오게".
- **드롭 증가:** 난이도가 4.0 이상이면 아이템이 조금 더 자주 나온다.
  - 적 처치 드롭 확률: 12% → 15%
  - 보너스 아이템 간격: ×0.8(평소 15~20초 → 12~16초, 보스전 8~12초 → 6.4~9.6초)

## Decision Summary
- **D07·D08([결정 문서](../../../decisions/2026-12-07-shop.md)).**
- "나왔다"는 **떨어진 것**(화면에 생성됨)이 기준이다. 먹었는지는 따지지 않는다. 판마다 `run.ultDropped`로 기록한다.
- 난이도 4.0 이상 구간: 1차 보스 처치 약 21초 뒤부터(3.8 → 4.3 상승 중), 2차 보스전(4.0), 그 이후 전부
- 아이템 종류 비중(`POWERUP_WEIGHTS`)과 P 레벨 상한 규칙은 그대로다.
- e2e 결정성: `lib.mjs`의 `start()`가 보장 드롭을 끈다(`ultGuaranteeOn = false`). 보너스 드롭(`nextBonusAtMs = Infinity`)·레벨 상한(`powerCapOn = false`)을 끄는 것과 같은 이유다. 보장 드롭은 이 Task의 체크에서만 켠다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/powerups.ts` :: `RICH_DROP`·`ULT_GUARANTEE`·`shouldForceUltDrop`(new), `shouldDropPowerup`, `nextBonusDelayMs`; modify
#### Details
- `BONUS_DROP` 아래에 추가한다.
  ```ts
  /** from this pressure on, items come a bit more often: kill drops ×1.25 (12% → 15%), bonus delay ×0.8 */
  export const RICH_DROP = { pressure: 4.0, chanceMul: 1.25, delayMul: 0.8 } as const;
  /** until the 2nd boss: if no ULT item has dropped yet this long after the 1st kill, one drops (20s before the 2nd boss) */
  export const ULT_GUARANTEE = { afterFirstKillMs: 20000 } as const;
  ```
- `nextBonusDelayMs`를 바꾼다(세 번째 인자 기본값 0 → 기존 호출·테스트는 그대로 동작한다).
  ```ts
  /** random ∈ [0, 1): uniform delay until the next bonus powerup (shorter while a boss lives, ×0.8 from pressure 4.0). */
  export function nextBonusDelayMs(random: number, bossAlive: boolean, pressure = 0): number {
    const [min, max] = bossAlive ? [BONUS_DROP.bossMinMs, BONUS_DROP.bossMaxMs] : [BONUS_DROP.minMs, BONUS_DROP.maxMs];
    const mul = pressure >= RICH_DROP.pressure ? RICH_DROP.delayMul : 1;
    return Math.round((min + random * (max - min)) * mul);
  }
  ```
- `shouldDropPowerup`를 바꾼다.
  ```ts
  /** random ∈ [0, 1): 12%, or 15% from pressure 4.0 */
  export function shouldDropPowerup(random: number, pressure = 0): boolean {
    const chance = pressure >= RICH_DROP.pressure ? POWERUP_DROP_CHANCE * RICH_DROP.chanceMul : POWERUP_DROP_CHANCE;
    return random < chance;
  }
  ```
- 새 함수(`shouldDropPowerup` 아래):
  ```ts
  /** One guaranteed ULT item before the 2nd boss: 1st boss dead, 2nd not here yet, 20s since the kill, none dropped this run. */
  export function shouldForceUltDrop(bossesDefeated: number, bossAlive: boolean, sinceKillMs: number, ultDropped: boolean): boolean {
    return !ultDropped && bossesDefeated === 1 && !bossAlive && sinceKillMs >= ULT_GUARANTEE.afterFirstKillMs;
  }
  ```

### I02. 판 상태
- Related Files:
  - `app/src/logic/runState.ts` :: `RunState`, `createRunState`; modify
#### Details
- `RunState`의 `ultCharges` 아래(T03의 `shopShield`가 있으면 그 아래)에 추가한다.
  ```ts
  /** a ULT item has dropped this run (the guarantee before the 2nd boss then stays off) */
  ultDropped: boolean;
  ```
- `createRunState()`에 `ultDropped: false,`를 추가한다.

### I03. GameScene 연결
- Related Files:
  - `app/src/scenes/GameScene.ts` :: import, 필드 `ultGuaranteeOn`(new), `create()`, `update()`, `onBossAppear`(spawnBoss), `killEnemy`, `dropPowerup`; modify
#### Details
- import: `import { applyPowerup, BONUS_DROP, nextBonusDelayMs, pickPowerupKind, PowerupKind, shouldDropPowerup, shouldForceUltDrop } from '../logic/powerups';`
- 필드: `private powerCapOn!: boolean;`(146행) 아래에 추가한다.
  ```ts
  /** guaranteed ULT item before the 2nd boss (e2e turns it off for deterministic checks) */
  private ultGuaranteeOn!: boolean;
  ```
  - `create()`의 `this.powerCapOn = true;`(265행) 아래에 `this.ultGuaranteeOn = true;`를 추가한다.
- `update()`의 보너스 블록(460~463행):
  - 현재:
    ```ts
    if (now >= this.run.nextBonusAtMs) {
      this.dropBonusPowerup();
      this.run.nextBonusAtMs = now + nextBonusDelayMs(Math.random(), this.boss !== null);
    }
    ```
  - 변경:
    ```ts
    if (now >= this.run.nextBonusAtMs) {
      this.dropBonusPowerup();
      this.run.nextBonusAtMs = now + nextBonusDelayMs(Math.random(), this.boss !== null, diff.pressure);
    }
    if (this.ultGuaranteeOn && shouldForceUltDrop(this.run.bossesDefeated, this.boss !== null, now - this.run.lastBossKillAtMs, this.run.ultDropped)) {
      this.dropBonusPowerup('ult'); // one ULT item before the 2nd boss, guaranteed
    }
    ```
  - `diff`는 이 함수 위쪽에서 이미 `const diff = this.diff;`로 선언돼 있다.
- `spawnBoss`(689~691행)의 보너스 당김:
  - `nextBonusDelayMs(Math.random(), true)` → `nextBonusDelayMs(Math.random(), true, this.diff.pressure)`
  - 보스 등장 순간의 `this.diff`는 직전 프레임 값이다(보스전 난이도는 다음 프레임부터 반영). 2차 보스 직전은 4.3이라 ×0.8이 적용된다. 그대로 둔다.
- `create()`의 `nextBonusDelayMs(Math.random(), false)`(267행)는 그대로 둔다(시작 난이도 0.4).
- `killEnemy`(876행):
  - `if (shouldDropPowerup(Math.random())) this.dropPowerup(x, y);` → `if (shouldDropPowerup(Math.random(), this.diff.pressure)) this.dropPowerup(x, y);`
  - 바로 아래 주석(`// after the powerup roll: e2e stubs Math.random in this order`)대로 `Math.random` 호출 순서는 바꾸지 않는다.
- `dropPowerup`(934행)에 선택 인자를 추가하고 ULT 기록을 남긴다.
  ```ts
  private dropPowerup(x: number, y: number, forced?: PowerupKind): void {
    const kind = forced ?? pickPowerupKind(Math.random());
    if (kind === 'power' && this.powerCapOn && !this.canDropPower()) {
      ...(그대로)
    }
    const powerup = this.powerups.get() as Sprite | null;
    if (!powerup) return;
    if (kind === 'ult') this.run.ultDropped = true;
    ...(그대로)
  }
  ```
  - `forced`가 있으면 `Math.random`을 쓰지 않는다. 기존 경로의 난수 순서는 그대로다.
  - `ultDropped`는 실제로 생성될 때만 `true`가 된다. 풀이 가득 차 생성에 실패하면 다음 프레임에 다시 시도한다.
- `dropBonusPowerup`(952~954행):
  ```ts
  /** Kill-independent bonus: falls from a random x at the top (y=-20 is inside the recycle margin). */
  private dropBonusPowerup(forced?: PowerupKind): void {
    this.dropPowerup(Phaser.Math.Between(BONUS_DROP.edgeMarginPx, GAME_WIDTH - BONUS_DROP.edgeMarginPx), -20, forced);
  }
  ```

### I04. 테스트 · e2e · README
- Related Files:
  - `app/test/logic/powerups.test.ts`; modify — import에 `RICH_DROP, shouldForceUltDrop, ULT_GUARANTEE` 추가
    - `'drops below 12%'` 아래에 추가:
      ```ts
      it('drops 15% from pressure 4.0', () => {
        expect(shouldDropPowerup(0.149, 4.0)).toBe(true);
        expect(shouldDropPowerup(0.151, 4.0)).toBe(false);
        expect(shouldDropPowerup(0.13, 3.99)).toBe(false);
        expect(RICH_DROP.pressure).toBe(4.0);
      });
      ```
    - `describe('nextBonusDelayMs')`에 추가:
      ```ts
      it('shortens bonus delays ×0.8 from pressure 4.0', () => {
        expect(nextBonusDelayMs(0, false, 4.0)).toBe(12000);
        expect(nextBonusDelayMs(0.999, false, 4.5)).toBe(15996);
        expect(nextBonusDelayMs(0, true, 4.0)).toBe(6400);
        expect(nextBonusDelayMs(0.5, true, 4.0)).toBe(8000);
        expect(nextBonusDelayMs(0, false, 3.9)).toBe(15000);
      });
      ```
    - 새 `describe('shouldForceUltDrop')`:
      ```ts
      describe('shouldForceUltDrop', () => {
        it('drops one ULT 20s after the 1st kill if none has dropped', () => {
          expect(ULT_GUARANTEE.afterFirstKillMs).toBe(20000);
          expect(shouldForceUltDrop(1, false, 20000, false)).toBe(true);
          expect(shouldForceUltDrop(1, false, 19999, false)).toBe(false);
          expect(shouldForceUltDrop(1, false, 30000, true)).toBe(false); // already dropped
          expect(shouldForceUltDrop(0, false, Infinity, false)).toBe(false); // before the 1st kill
          expect(shouldForceUltDrop(1, true, 30000, false)).toBe(false); // the 2nd boss is here
          expect(shouldForceUltDrop(2, false, 30000, false)).toBe(false); // after the 2nd boss
        });
      });
      ```
  - `app/e2e/lib.mjs` :: `start()`; modify
    - `s.powerCapOn = false;` 다음에 ` s.ultGuaranteeOn = false;`를 추가한다(같은 `page.evaluate` 한 줄 안).
    - 그 줄 끝 주석 끝에 `// guaranteed ULT drop off too (one e2e check turns it on)`을 덧붙인다.
  - `app/e2e/weapon-powerups.mjs`; modify — 맨 끝 `'Lv21 fps'` 체크 **앞**(`await t.game((s) => { s.run.powerLevel = 21; ...` 줄 앞)에 추가한다.
    ```js
    // one ULT item is guaranteed before the 2nd boss: 20s after the 1st kill if none has dropped
    await t.game((s) => {
      s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
      s.run.ultDropped = false;
      s.run.bossesDefeated = 1;
      s.run.lastBossKillAtMs = s.run.elapsedMs - 19000; // 1s before the mark
      s.ultGuaranteeOn = true;
      return 1;
    });
    await t.sleep(200);
    const ug0 = await t.game((s) => ({ dropped: s.run.ultDropped, ults: s.powerups.getChildren().filter((p) => p.active && p.getData('kind') === 'ult').length }));
    await t.game((s) => { s.run.lastBossKillAtMs = s.run.elapsedMs - 20500; return 1; });
    await t.sleep(300);
    const ug1 = await t.game((s) => ({ dropped: s.run.ultDropped, ults: s.powerups.getChildren().filter((p) => p.active && p.getData('kind') === 'ult').length }));
    await t.sleep(300);
    const ug2 = await t.game((s) => s.powerups.getChildren().filter((p) => p.active && p.getData('kind') === 'ult').length);
    await t.game((s) => { s.ultGuaranteeOn = false; s.run.bossesDefeated = 0; s.run.lastBossKillAtMs = -Infinity; s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true)); return 1; });
    t.check('guaranteed ULT item 20s after the 1st kill, only once', !ug0.dropped && ug0.ults === 0 && ug1.dropped && ug1.ults === 1 && ug2 === 1, { ug0, ug1, ug2 });
    ```
    - `ug2 === 1`: 같은 판에서 두 번째로 떨어지지 않는지 본다. 떨어진 아이템은 초속 몇십 px로 내려오므로 600ms 안에는 화면 밖으로 나가지 않는다. 기체가 먹으면 0이 될 수 있다. 실패하면 이 체크 앞에서 `s.player.setPosition(288, 700)`으로 기체를 아래쪽에 둔다(아이템은 y=-20에서 생성).
  - `README.md` :: `## 게임 규칙`의 `- **파워업**` 줄; modify
    - `(적 처치 시 12% + 15~20초마다 화면 위에서 보너스 1개, 보스전 중에는 8~12초마다)` → `(적 처치 시 12% + 15~20초마다 화면 위에서 보너스 1개, 보스전 중에는 8~12초마다. 난이도 4.0 이상에서는 처치 15%·보너스 간격 ×0.8. 2차 보스 전 ULT 아이템 최소 1개 보장 — 1차 보스 처치 20초 뒤까지 안 나왔으면 위에서 떨어짐)`

## Acceptance Criteria
- [ ] 1차 보스 처치 20초 뒤까지 ULT 아이템이 한 번도 안 떨어졌으면 그때 1개가 떨어지고, 그 판에서 다시 강제로 떨어지지 않는다.
- [ ] 그 전에 ULT가 저절로 떨어졌으면 강제 드롭이 없다. 2차 보스가 나온 뒤에는 보장 규칙이 없다.
- [ ] 난이도 4.0 이상에서 처치 드롭 15%, 보너스 간격 ×0.8이다. 4.0 미만은 그대로다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`, FPS ≥ 55
  - T03의 전체 실행과 합쳐도 된다(T03을 먼저 커밋한 뒤 T04 전체 실행). 무작위로 흔들리는 체크가 실패하면 해당 스위트를 다시 돌린다.

## Commit Message
```text
feat(items): a guaranteed ULT item before the 2nd boss, more drops from pressure 4.0

Plan: 2026-12-07-shop
Phase: P01-shop
Task: T04-item-drops

- 20s after the 1st kill a ULT item drops if none has dropped this run (once)
- from pressure 4.0: kill drops 15% (was 12%), bonus delays x0.8
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
