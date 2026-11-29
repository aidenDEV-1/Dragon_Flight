# Task: T04 Shift 대쉬 + 가장자리 박치기 + HUD 쿨타임

## Status: pending

## Goal
Shift 를 누르면 현재 이동 방향(8방향)으로 0.1초 동안 120px 대쉬하고, 그 0.1초 동안 무적이다. 쿨타임 3초. 방향키 입력이 없으면 아무 일도 없고 쿨타임도 소모되지 않는다. 대쉬 중에는 잔상이 줄지어 남는 '스슥' 연출만 쓰고, 기체 크기는 바뀌지 않는다. 화면 가장자리에 막히면 짧은 카메라 흔들림으로 '박치기' 느낌을 준다. HUD 에 쿨타임 바가 보인다.

## Decision Summary
- D05: 120px / 100ms(=1200px/s), cooldown 3000ms, 무적 100ms(기존 무적을 줄이지 않음: max), 입력 없으면 무시, 가장자리 박치기 연출.
- 규칙은 `logic/dash.ts` 순수 함수, 입력·연출은 GameScene.

## Implementation

### I01. 대쉬 규칙 (순수)
- Related Files:
  - `app/src/logic/dash.ts` :: `DASH`, `DashState`, `createDash`, `dashDirection`, `tryStartDash`, `isDashing`, `dashCooldownRatio`; new
  - `app/src/logic/runState.ts` :: `RunState.dash: DashState`; modify (`createRunState` 에 `dash: createDash()`)
#### Details
- ```ts
  // Pure: must not import phaser. nowMs is game time.
  export const DASH = { distancePx: 120, durationMs: 100, cooldownMs: 3000, invincibleMs: 100 } as const;
  export const DASH_SPEED = (DASH.distancePx * 1000) / DASH.durationMs; // 1200 px/s

  export interface DashState {
    /** game time when the next dash is allowed */
    readyAtMs: number;
    /** game time when the current dash ends (<= now: not dashing) */
    activeUntilMs: number;
    dirX: number;
    dirY: number;
    /** edge bump already played for this dash */
    bumped: boolean;
  }
  export function createDash(): DashState; // { readyAtMs: 0, activeUntilMs: 0, dirX: 0, dirY: 0, bumped: false }

  /** Normalized 8-way direction from input axes (-1/0/1); null when both are 0. */
  export function dashDirection(axisX: number, axisY: number): { x: number; y: number } | null;

  /** Starts a dash when ready and a direction exists; otherwise returns the same state object. */
  export function tryStartDash(state: DashState, axisX: number, axisY: number, nowMs: number): DashState;

  export function isDashing(state: DashState, nowMs: number): boolean; // nowMs < activeUntilMs

  /** 0 = just used, 1 = ready. */
  export function dashCooldownRatio(state: DashState, nowMs: number): number;
  // ready → 1; else clamp01(1 - (readyAtMs - now) / DASH.cooldownMs)
  ```
- `tryStartDash`: `now < readyAtMs` → 그대로; dir null → 그대로; else `{ readyAtMs: now + 3000, activeUntilMs: now + 100, dirX, dirY, bumped: false }`.

### I02. GameScene 입력·이동·무적·연출
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `readAxes`(신규), `updateMovement`, `useDash`(신규 arrow field), create 키 바인딩; modify
#### Details
- `updateMovement` 의 축 계산을 `private readAxes(): { x: -1|0|1; y: -1|0|1 }` 로 분리(대쉬와 공유).
- create(): `kb.on('keydown-SHIFT', this.useDash);` (keyboard 리스너는 씬 종료 시 Phaser 가 정리 — 기존 SPACE 와 동일).
- ```ts
  private useDash = (): void => {
    if (!this.run || this.run.isOver) return;
    const now = this.run.elapsedMs;
    const a = this.readAxes();
    const next = tryStartDash(this.run.dash, a.x, a.y, now);
    if (next === this.run.dash) return;          // not ready or no direction
    this.run.dash = next;
    this.run.health = { ...this.run.health, invincibleUntilMs: Math.max(this.run.health.invincibleUntilMs, now + DASH.invincibleMs) };
    this.spawnDashGhost();
  };
  ```
- `updateMovement()`: `if (isDashing(this.run.dash, now)) { this.player.setVelocity(d.dirX * DASH_SPEED, d.dirY * DASH_SPEED); this.checkDashBump(); return; }` 그 외 기존 로직.
- `checkDashBump()`: `const b = (this.player.body as Phaser.Physics.Arcade.Body).blocked;` 대쉬 방향 성분이 막힌 면을 향하면(`dirX<0&&b.left || dirX>0&&b.right || dirY<0&&b.up || dirY>0&&b.down`) 그리고 `!dash.bumped`:
  - `this.run.dash = { ...dash, bumped: true, activeUntilMs: now }` (대쉬 종료)
  - `this.cameras.main.shake(80, 0.004)`
  - 기체 크기·스케일은 절대 바꾸지 않는다(사용자 지시: 작아지거나 찌그러지는 연출 없음, 히트박스 고정).
  - **주의**: `setCollideWorldBounds(true)` 가 있어야 `blocked` 가 채워진다(이미 설정됨).
- "스슥" 연출 = 잔상(afterimage)만 사용:
  - `spawnDashGhost()`: 플레이어 현재 위치에 `this.add.image(x, y, TextureKeys.Player).setAlpha(0.45).setTint(0x80deea).setDepth(9)` → tween `alpha: 0`, 180ms, onComplete `destroy()`.
  - 대쉬 시작 시 1개 + 대쉬 중 매 33ms 마다 1개(0.1초 동안 총 약 4개) → 이동 경로에 잔상이 줄지어 남는다. 구현: `DashState` 외에 GameScene 필드 `nextGhostAtMs` 를 두고 `updateMovement` 의 대쉬 분기에서 `now >= nextGhostAtMs` 면 생성 후 `+33`. create() 에서 0 초기화.
  - 스케일·회전·틴트를 플레이어 본체에 적용하지 않는다. 무적 깜빡임(alpha) 로직은 기존 그대로(0.1초라 거의 보이지 않음).

### I03. HUD 쿨타임 바
- Related Files:
  - `app/src/ui/Hud.ts` :: `dashBar`, `updateDash`; modify
#### Details
- 위치: ULT 바 바로 위 `DASH_BAR_X = ULT_BAR_X`, `DASH_BAR_Y = ULT_BAR_Y - 12`, `DASH_BAR_W = 80`, `DASH_BAR_H = 5`; 라벨 `'DASH'` 12px muted, 오른쪽 정렬 at `(ULT_BAR_X - 8, DASH_BAR_Y - 4)`.
- `update(run)` 에서 `dashCooldownRatio(run.dash, run.elapsedMs)` 를 1/20 단위로 양자화(`Math.floor(r*20)`)해 변할 때만 다시 그림. 준비 완료(1)면 `0x80deea`, 충전 중 `0x546e7a`.

### I04. 테스트
- Related Files:
  - `app/test/logic/dash.test.ts`; new
  - `app/e2e/dash.mjs`; new (T07 에서 run-all 에 등록)
#### Details
- unit: `dashDirection(0,0)=null`, `(1,0)={1,0}`, `(1,-1)` 길이 1; `tryStartDash` 준비됨+방향 → activeUntil=now+100, readyAt=now+3000; 쿨 중 → 동일 참조; 방향 없음 → 동일 참조(쿨 미소모); `isDashing` 경계(now+99 true, now+100 false); `dashCooldownRatio` 0 / 0.5 / 1.
- e2e dash.mjs (spawn 정지: `spawnAccumulatorMs=-1e12`, `nextBonusAtMs=Infinity` 는 T06 이후 필드 — 존재 시 설정):
  1. 플레이어 (240,600), `keyboard.down('ArrowRight')` + `press('Shift')` → 150ms 후 x 증가 ≥ 100(이동 300px/s 기여분 포함 허용 범위 100–170), 그 직후 `invincibleUntilMs - elapsedMs` 가 대쉬 시점 기준 +100 이었는지(대쉬 직후 스냅샷으로 확인).
  2. 즉시 다시 Shift → 위치 변화가 일반 이동만큼(대쉬 없음).
  3. 방향키 없이 Shift → `run.dash.readyAtMs` 불변.
  4. 가장자리: x=470 에서 오른쪽 대쉬 → `run.dash.bumped === true`, player.x ≤ 480, 스크린샷 `dash-bump.png`.
  5. HUD: 대쉬 직후 바 비율 < 0.1, 3.1초 후 1.

## Acceptance Criteria
- [ ] Shift+방향 → 0.1초 120px 이동, 0.1초 무적(기존 더 긴 무적은 유지)
- [ ] 쿨타임 3초, 입력 없으면 쿨 미소모
- [ ] 대쉬 경로에 잔상이 남고 기체 크기·히트박스는 불변
- [ ] 가장자리에서 카메라 흔들림 1회, 화면 밖으로 나가지 않음
- [ ] HUD DASH 바가 차오르고 준비 시 색 변경

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test` — PASS
- `npm --prefix app run build` — 성공
- (dev 서버) `node app/e2e/dash.mjs` — PASS

## Commit Message
```text
feat(player): add a Shift dash with an edge bump and a HUD cooldown bar

Plan: 2026-11-29-weapon-dash-coins
Phase: P01-weapon-dash-coins
Task: T04-dash

- 120px over 0.1s in the input direction, 3s cooldown, 0.1s invincibility
- no input means no dash and no cooldown spent
- afterimage trail during the dash; ship size never changes
- hitting a screen edge shakes the camera once
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
