# Task: T03 궁극기(Space)

## Status: pending

## Goal
게이지가 100% 차면 **Space** 로 궁극기를 쓸 수 있게 한다. 효과는 화면의 일반 적 전부 처치(처치 수 인정) + 1.5초 무적 + 화면 번쩍임. 게이지는 적 처치(+2%)와 시간 경과(초당 +1%)로 차고, 화면 하단 바로 보인다. 적 탄과 지뢰 경고는 지우지 않는다. 보스 피해(최대 체력 10%)·보스 명중 충전은 T07 에서 연결한다.

## Decision Summary
- D16: 100% 에서 1회 사용(누적 없음), 처치 +2%, 초당 +1%, 보스 명중 +0.1%(T07), 보스 10% 피해(T07), 1.5초 무적, 적 탄 유지.
- D17: 게이지는 화면 하단 가로 바, 가득 차면 'SPACE!' 깜빡임.
- **[이 Task 결정] 궁극기로 죽인 적은 게이지를 채우지 않는다** — 화면 가득한 적을 한 번에 처치하면 곧바로 수십 % 가 다시 차서 연속 사용되는 것을 막기 위함.

## Implementation

### I01. 게이지 규칙

- Related Files:
  - `app/src/logic/ultimate.ts` :: 상수와 순수 함수; new
  - `app/src/logic/runState.ts` :: `RunState.ultGauge: number`(초기 0); modify

#### Details
- ```ts
  // Pure rules: must not import phaser.
  export const ULT_MAX = 100;
  export const ULT_PER_KILL = 2;
  export const ULT_PER_SECOND = 1;
  export const ULT_PER_BOSS_HIT = 0.1;
  export const ULT_INVINCIBLE_MS = 1500;
  export const ULT_BOSS_DAMAGE_RATIO = 0.1;

  export function chargeUlt(gauge: number, amount: number): number;  // clamp to [0, 100]; NaN gauge → 0
  export function chargeByTime(gauge: number, dtMs: number): number;  // chargeUlt(gauge, dtMs / 1000 * ULT_PER_SECOND)
  export function canUseUlt(gauge: number): boolean;                  // gauge >= ULT_MAX
  export function ultInvincibleUntil(currentUntilMs: number, nowMs: number): number; // max(current, now + 1500)
  ```

### I02. GameScene 연결

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `create`(Space 키), `update`(시간 충전), `killEnemy`(옵션), `useUltimate`(신규); modify

#### Details
- `create()`: `kb.on('keydown-SPACE', this.useUltimate);` — 키보드 리스너는 씬 종료 시 Phaser 가 자동 제거하므로 SHUTDOWN 해제 불필요(GameScene 의 `game.events` 리스너와 다름). 일시정지 중에는 씬 입력이 처리되지 않아 사용 불가(의도대로).
- `useUltimate` 는 **화살표 함수 필드**:
  ```ts
  private useUltimate = (): void => {
    if (!this.run || this.run.isOver || !canUseUlt(this.run.ultGauge)) return;
    const now = this.run.elapsedMs;
    this.run.ultGauge = 0;
    for (const enemy of this.enemies.getChildren() as Sprite[]) {
      if (!enemy.active) continue;
      if (enemy.x < -20 || enemy.x > GAME_WIDTH + 20 || enemy.y < -20 || enemy.y > GAME_HEIGHT + 20) continue; // on screen only
      this.killEnemy(enemy, { chargeUlt: false });
    }
    // T07: boss takes ULT_BOSS_DAMAGE_RATIO of max HP here
    this.run.health = { ...this.run.health, invincibleUntilMs: ultInvincibleUntil(this.run.health.invincibleUntilMs, now) };
    this.cameras.main.flash(300, 255, 255, 255);
    this.hud.flash('ULTIMATE!');
  };
  ```
  - 반복 중 `killEnemy` 가 `disableBody` 를 호출해도 `getChildren()` 배열은 그대로라 순회 안전(그룹에서 제거하지 않음).
- `killEnemy(enemy: Sprite, opts: { chargeUlt?: boolean } = {})`: 기존 처리 + `if (opts.chargeUlt !== false) this.run.ultGauge = chargeUlt(this.run.ultGauge, ULT_PER_KILL);` 처치 수·파워업 드롭은 궁극기 처치에도 적용.
- `update()`: `this.run.ultGauge = chargeByTime(this.run.ultGauge, dt);` (isOver 체크 이후, 일시정지 중엔 update 자체가 멈춤).
- 무적 깜빡임은 기존 `isInvincible` 로직이 그대로 표시.

### I03. HUD 게이지 바

- Related Files:
  - `app/src/ui/Hud.ts` :: `ultBar`(Graphics), `ultLabel`, `ultReady`(Text), `update` 확장; modify

#### Details
- 상수: `ULT_BAR_X = 90`, `ULT_BAR_W = 300`, `ULT_BAR_H = 10`, `ULT_BAR_Y = GAME_HEIGHT - 22`.
- 생성: `ultLabel` = text(`ULT_BAR_X - 8`, `ULT_BAR_Y - 4`, 'ULT', 14px, `COLORS.muted`, origin (1,0)); `ultBar` = `scene.add.graphics().setDepth(HUD_DEPTH).setScrollFactor(0)`; `ultReady` = text(`ULT_BAR_X + ULT_BAR_W + 8`, `ULT_BAR_Y - 5`, 'SPACE!', 14px bold, `COLORS.accent`, origin (0,0)) 처음엔 visible false.
- `update(run)` 에서 `pct = Math.floor(run.ultGauge)` 가 이전 값과 다를 때만 다시 그림: `clear()` → 배경 `fillStyle(0x263238, 0.9).fillRect(X, Y, W, H)` → 채움 `fillStyle(pct >= 100 ? 0xffd54f : 0xffb300).fillRect(X, Y, W * pct / 100, H)` → 테두리 `lineStyle(1, 0xffffff, 0.4).strokeRect(X, Y, W, H)`.
- `ultReady.setVisible(pct >= 100)`, 보일 때 알파 깜빡임: `setAlpha(Math.floor(run.elapsedMs / 250) % 2 ? 0.4 : 1)`.

### I04. 테스트

- Related Files:
  - `app/test/logic/ultimate.test.ts` :: new

#### Details
- `chargeUlt(99, 5) === 100`, `chargeUlt(0, -3) === 0`, `chargeUlt(NaN, 2) === 2`
- `chargeByTime(0, 1000) === 1`, `chargeByTime(50, 100_000) === 100`
- `canUseUlt(99.99) === false`, `canUseUlt(100) === true`
- `ultInvincibleUntil(5000, 1000) === 5000`, `ultInvincibleUntil(0, 1000) === 2500`

## Acceptance Criteria
- [ ] 게이지가 시간(약 100초)과 처치로 차고, 하단 바와 'SPACE!' 로 보임
- [ ] 100% 미만에서 Space 는 아무 일도 안 함
- [ ] 100% 에서 Space → 화면 적 전멸, 처치 수 증가, 게이지 0, 1.5초 깜빡임 동안 적 탄에 맞아도 체력 유지, 화면 적 탄은 남아 있음
- [ ] 테스트·타입 검사·빌드 통과

## Validation
- `npm --prefix app test` — ultimate 포함 전체 PASS
- `npm --prefix app run typecheck && npm --prefix app run build`
- 브라우저: 콘솔 `s=__SKY_GAME__.scene.getScene('Game'); s.run.ultGauge=100` → Space → `s.enemies.countActive(true)` 가 0(화면 밖 대기 적 제외), `s.run.ultGauge===0`

## Commit Message
```text
feat(ultimate): add space-bar ultimate with charge gauge

Plan: 2026-11-28-difficulty-enemies-boss
Phase: P01-combat-expansion
Task: T03-ultimate

- charge the gauge by kills and elapsed time and draw it at the bottom
- clear on-screen enemies with kill credit and grant 1.5s invincibility
- keep enemy bullets; ultimate kills do not recharge the gauge
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
