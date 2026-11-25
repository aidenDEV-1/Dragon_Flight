# Task: T04 파워업 · HUD · 일시정지

## Status: done

## Goal
적 처치 시 확률적으로 파워업이 떨어지고 획득하면 무기 단계가 올라가며, 화면 상단 HUD 에 HP·생존 시간·처치 수·무기 단계가 실시간 표시되고, ESC 또는 브라우저 창 포커스 이탈 시 게임이 일시정지(생존 시간 정지)되며 ESC 로 재개되도록 한다.

## Decision Summary
- D10: 처치 시 `POWERUP_DROP_CHANCE`(12%) 드롭, 획득 시 `nextPowerLevel`. 최대 단계에서 획득해도 아무 효과 없음(드롭은 계속).
- D14: ESC 일시정지/재개, 일시정지 중 생존 시간 정지, 사운드 없음.
- 포커스 이탈 자동 일시정지는 D14 의 "일시정지 중 시간 정지"를 탭 전환/다른 창 클릭에도 일관되게 적용하기 위한 보완(새 기능 아님).

## Implementation

### I01. 파워업 드롭 / 획득

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `powerups` 필드, `killEnemy`, `onPlayerGetPowerup`, `update` 회수 로직 — modify

#### Details
- 상수: `POWERUP_FALL_SPEED = 110` (px/s), 풀 `maxSize: 20`.
- `create()` 에 추가: `this.powerups = this.physics.add.group({ defaultKey: TextureKeys.Powerup, maxSize: 20 });` `this.physics.add.overlap(this.player, this.powerups, this.onPlayerGetPowerup, undefined, this);`
- `killEnemy(enemy)` 에서 `disableBody` **전에** 좌표 저장(`const { x, y } = enemy;`) 후 `if (shouldDropPowerup(Math.random())) this.dropPowerup(x, y);`
- `dropPowerup(x, y)`: `const p = this.powerups.get() as Sprite | null; if (!p) return; p.enableBody(true, x, y, true, true); p.setVelocity(0, POWERUP_FALL_SPEED);` + 회전 연출 `p.setAngularVelocity(90)`.
- `onPlayerGetPowerup(_player, pObj)`: `if (!p.active) return; p.disableBody(true, true); const before = this.run.powerLevel; this.run.powerLevel = nextPowerLevel(before);` 단계가 올랐으면 `this.hud.flash('POWER UP!')`, 이미 최대면 `this.hud.flash('MAX POWER')`.
- `update` 의 화면 밖 회수 대상에 `powerups` 추가.
- 피격 시 파워 단계 감소 **없음**.

### I02. HUD

- Related Files:
  - `app/src/ui/Hud.ts` :: `Hud` — 상단 정보 표시; new
  - `app/src/scenes/GameScene.ts` :: `hud` 필드, `create`/`update` — modify

#### Details
- **Signatures & Types**:
  ```ts
  import Phaser from 'phaser';
  import type { RunState } from '../logic/runState';

  export class Hud {
    constructor(scene: Phaser.Scene);
    update(run: RunState): void;
    flash(message: string): void;
  }
  ```
- 레이아웃(모든 텍스트 `setDepth(100)`, `setScrollFactor(0)`, `fontFamily: FONT_FAMILY`, 그림자 `setShadow(1, 1, '#000', 2)`):
  | 요소 | 위치/origin | 폰트 | 내용 |
  | :-- | :-- | :-- | :-- |
  | hpText | (12, 10), origin (0,0) | 20px, `COLORS.danger` | `'♥'.repeat(hp) + '♡'.repeat(PLAYER_MAX_HP - hp)` |
  | timeText | (GAME_WIDTH/2, 10), origin (0.5,0) | 22px bold, `COLORS.text` | `formatClock(elapsedMs, true)` |
  | killsText | (GAME_WIDTH-12, 10), origin (1,0) | 18px, `COLORS.text` | `` `처치 ${kills}` `` |
  | powerText | (GAME_WIDTH-12, 34), origin (1,0) | 16px, `COLORS.accent` | `` `Lv ${powerLevel}` `` (최대면 `'Lv MAX'`) |
  | flashText | (GAME_WIDTH/2, GAME_HEIGHT*0.35), origin 0.5 | 28px bold, `COLORS.accent` | 평소 `alpha 0` |
- `update(run)`: 이전 값과 **다를 때만** `setText` (매 프레임 setText 는 캔버스 텍스처 재생성으로 비용 큼 — 시간 텍스트는 1/10초 단위 문자열이 바뀔 때만).
- `flash(msg)`: 기존 tween 이 있으면 `stop()`, `setText(msg).setAlpha(1).setY(base)`, `scene.tweens.add({ targets, alpha: 0, y: base - 30, duration: 900, ease: 'Cubic.easeOut' })`.
- 점수(합산)는 HUD 에 표시하지 않음(결정 D07 범위: 결과 화면에서 표시). 
- GameScene `create()` 마지막에 `this.hud = new Hud(this);`, `update()` 끝에 `this.hud.update(this.run);`.

### I03. 일시정지

- Related Files:
  - `app/src/scenes/PauseScene.ts` :: `PauseScene` — 오버레이 + 재개; new
  - `app/src/scenes/GameScene.ts` :: `pauseGame`, ESC/블러 리스너 등록·해제 — modify
  - `app/src/main.ts` :: `scene` 배열에 `PauseScene` 추가(GameScene 뒤, GameOverScene 앞) — modify

#### Details
- **GameScene**:
  ```ts
  private pauseGame = (): void => {
    if (this.run.isOver || !this.scene.isActive()) return;
    this.scene.launch(SceneKeys.Pause);
    this.scene.pause();
  };
  ```
  - `create()`: `this.input.keyboard!.on('keydown-ESC', this.pauseGame);` `this.game.events.on(Phaser.Core.Events.BLUR, this.pauseGame);` `this.game.events.on(Phaser.Core.Events.HIDDEN, this.pauseGame);`
  - **해제 필수**: `this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.game.events.off(Phaser.Core.Events.BLUR, this.pauseGame); this.game.events.off(Phaser.Core.Events.HIDDEN, this.pauseGame); });` — `game.events` 는 씬보다 오래 사는 전역 이미터라 해제하지 않으면 재시작할 때마다 리스너가 누적되고, GameOver/Title 화면에서도 블러 시 종료된 GameScene 을 pause 하려 함.
  - `this.events.on(Phaser.Scenes.Events.RESUME, () => this.input.keyboard!.resetKeys());` — 일시정지 중 뗀 키가 '눌림' 상태로 남아 재개 직후 플레이어가 혼자 움직이는 문제 방지. (RESUME 리스너도 SHUTDOWN 시 `this.events.off(...)`)
  - `pauseGame` 을 **화살표 함수 필드**로 정의해 on/off 에 같은 참조를 넘긴다(bind 를 매번 하면 off 가 안 됨). 단, 화살표 필드는 생성자 1회만 만들어지므로 재시작해도 동일 참조 — 문제없음.
- **PauseScene**:
  - `create()`: 반투명 사각형 `this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setOrigin(0)`; 중앙 `'일시정지'`(40px bold), 아래 `'ESC: 계속하기'`(20px, `COLORS.muted`).
  - `this.input.keyboard!.once('keydown-ESC', () => { this.scene.resume(SceneKeys.Game); this.scene.stop(); });`
  - ESC 키 한 번 누름이 "일시정지 → 즉시 재개" 로 이어지지 않는 이유: PauseScene 리스너는 해당 keydown 처리 후 `create` 에서 등록되므로 같은 이벤트를 받지 않는다. 일시정지된 GameScene 의 입력 플러그인은 이벤트를 처리하지 않으므로 재개 시 중복 pause 도 없음. 이 가정이 실제로 깨지면(즉시 재개 현상) PauseScene 에서 `this.time.delayedCall(100, register)` 로 등록 지연.

## Execution Notes (2026-11-25)
- 브라우저 자동 검증(playwright-core + Chrome): HUD, 파워업 Lv2/MAX, ESC 일시정지·재개(시간 점프 없음), 일시정지 중 뗀 키 고착 없음, window blur/hidden 자동 일시정지, **65초 이탈 후 복귀 → 재개 → 사망 시 처치 수 유지·이탈 시간 제외 기록**, 게임오버 화면 blur 무해, 5회 재시작 후 리스너 수 불변(blur 4 / hidden 2), 페이지 오류 없음.
- 120초 연속 실행(Lv5, 무적): FPS 60 유지, 오브젝트 수 상한 내 유지(T03 Acceptance 의 장시간 항목 포함 확인).

## Acceptance Criteria
- [ ] 적 처치 약 8마리당 1개 꼴로 파워업이 떨어지고, 획득 시 'POWER UP!' 표시와 함께 탄 패턴이 표(Lv1~5)대로 변함; Lv5 에서 획득 시 'MAX POWER'
- [ ] HUD 의 HP/시간/처치/Lv 가 실시간으로 맞게 표시됨
- [ ] ESC → 오버레이 표시, 시간·적·탄 정지 → ESC → 그대로 이어짐(시간 점프 없음)
- [ ] 플레이 중 다른 창 클릭/탭 전환 → 돌아오면 일시정지 상태
- [ ] **(사용자 요구, D14)** ESC 일시정지 → 다른 탭/앱으로 이동해 1분 이상 머문 뒤 복귀 → ESC 재개 → 사망 시 GameOver 의 생존 시간이 '실제 플레이한 시간'(자리 비운 시간 제외)이고 처치 수가 유지되며, 그 기록이 정상 저장(T05 완료 후 랭킹 반영)됨. 자리 비운 동안 게임 상태가 초기화되거나 기록이 사라지면 실패
- [ ] 게임오버 후 다른 창 클릭해도 오류 없음, 5판 연속 재시작 후에도 ESC 1회로 정상 일시정지(리스너 누적 없음)

## Validation
- `npm --prefix app run typecheck` — 오류 없음
- `npm --prefix app test` — 기존 테스트 PASS
- `npm --prefix app run dev` → `http://localhost:5180` 수동 확인(위 Acceptance)
- 리스너 누적 확인: 임시로 `pauseGame` 첫 줄에 `console.count('pause')` 를 넣고 5판 재시작 후 다른 창 클릭 → 블러 1회당 카운트가 1만 증가하는지 확인 → 확인 후 **반드시 삭제**하고 커밋

## Commit Message
```text
feat(app): add powerup drops, HUD and pause handling

Plan: 2026-11-24-vertical-shooter-ranking
Phase: P02-game-client
Task: T04-powerup-hud-pause

- drop powerups on kills and raise weapon level up to max
- show HP, survival clock, kills and weapon level in HUD
- pause on ESC, window blur and tab hide with listener cleanup on shutdown
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
