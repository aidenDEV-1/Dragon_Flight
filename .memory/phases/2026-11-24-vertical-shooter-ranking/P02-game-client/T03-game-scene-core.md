# Task: T03 GameScene 핵심 플레이 루프

## Status: done

## Goal
타이틀에서 Enter/Space 로 시작해 플레이어가 방향키/WASD 로 8방향 이동하고, 현재 무기 단계대로 자동 발사하며, 시간 비례로 강해지는 적이 위에서 내려오며 플레이어를 조준 사격하고, 충돌 시 적 체력·플레이어 HP·처치 수·생존 시간이 갱신되어 HP 0 이면 결과(`kills`, `survivalMs`)를 들고 GameOverScene(임시)으로 넘어가는 **플레이 가능한 게임 루프**를 만든다.

## Decision Summary
- D10/D11/D12: 자동 발사, HP 3 + 무적, 시간 비례 난이도, 키보드 전용, 화면 밖 이동 불가.
- 생존 시간은 **씬 update 의 delta 누적값**(`elapsedMs`)으로만 측정한다 → 일시정지(T04) 시 update 가 멈춰 자동으로 시간도 멈춤. 모든 게임 내 타이머(발사·스폰·적 사격·무적)는 `elapsedMs` 기준(`this.time.now`/`Date.now()` 사용 금지).
- 규칙 수치는 T02 의 `getDifficulty`, `getWeaponSpec`, `applyHit` 반환값만 사용(씬에 매직넘버 금지; 씬 고유 상수는 아래 표에 명시된 것만).

## Implementation

### I01. 실행 상태 모델

- Related Files:
  - `app/src/logic/runState.ts` :: `RunState`, `createRunState` — 한 판의 가변 상태; new

#### Details
- Phaser 미의존 순수 모듈:
  ```ts
  import { createHealth, HealthState } from './playerHealth';
  import { MIN_POWER_LEVEL } from './weapon';

  export interface RunState {
    elapsedMs: number;
    kills: number;
    health: HealthState;
    powerLevel: number;
    nextFireAtMs: number;
    spawnAccumulatorMs: number;
    isOver: boolean;
  }
  export function createRunState(): RunState {
    return { elapsedMs: 0, kills: 0, health: createHealth(), powerLevel: MIN_POWER_LEVEL, nextFireAtMs: 0, spawnAccumulatorMs: 0, isOver: false };
  }
  ```

### I02. GameScene

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `GameScene` — 플레이 씬; new
  - `app/src/scenes/GameOverScene.ts` :: `GameOverScene`, `GameOverData` — 임시 결과 화면(T05 에서 완성); new
  - `app/src/scenes/TitleScene.ts` :: `TitleScene` — Enter/Space 로 Game 시작 추가; modify
  - `app/src/main.ts` :: `scene` 배열 — `[BootScene, TitleScene, GameScene, GameOverScene]`; modify

#### Details
- **씬 고유 상수** (`GameScene.ts` 상단 `const`):
  | 이름 | 값 | 의미 |
  | :-- | :-- | :-- |
  | `PLAYER_SPEED` | 300 | px/s |
  | `PLAYER_HITBOX` | 12 | 플레이어 판정 박스 한 변(텍스처 32 보다 작게 — 탄막 장르 관례) |
  | `PLAYER_START_Y` | `GAME_HEIGHT - 100` | |
  | `ENEMY_SPAWN_MARGIN_X` | 30 | 스폰 x ∈ [30, GAME_WIDTH-30] |
  | `OFFSCREEN_MARGIN` | 40 | 화면 밖 이만큼 벗어나면 회수 |
  | `STARFIELD_SPEED` | 60 | px/s |
  | `MAX_FRAME_DELTA_MS` | 50 | delta 상한(탭 전환 후 순간 점프 방지) |
  | `GAME_OVER_DELAY_MS` | 700 | 사망 연출 후 전환 지연 |
  | 풀 크기 | playerBullets 200, enemies 60, enemyBullets 300 | `maxSize` |
- **필드** (선언만, 초기값은 `create()` 에서 — T01 의 `useDefineForClassFields` 함정):
  ```ts
  export class GameScene extends Phaser.Scene {
    private run!: RunState;
    private player!: Phaser.Physics.Arcade.Sprite;
    private playerBullets!: Phaser.Physics.Arcade.Group;
    private enemies!: Phaser.Physics.Arcade.Group;
    private enemyBullets!: Phaser.Physics.Arcade.Group;
    private starfield!: Phaser.GameObjects.TileSprite;
    private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
    private wasd!: { up: Phaser.Input.Keyboard.Key; down: Phaser.Input.Keyboard.Key; left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key };
    constructor() { super(SceneKeys.Game); }
  }
  ```
- **`create()` 순서**:
  1. `this.run = createRunState();` `this.physics.resume();` (이전 판의 `physics.pause()` 잔존 방지 — 씬 재시작 시 Arcade World 의 isPaused 가 남을 수 있음)
  2. `this.starfield = this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, TextureKeys.Starfield).setOrigin(0, 0);`
  3. 그룹: `this.physics.add.group({ defaultKey: TextureKeys.PlayerBullet, maxSize: 200 })`, enemies(`TextureKeys.Enemy`, 60), enemyBullets(`TextureKeys.EnemyBullet`, 300).
  4. 플레이어: `this.physics.add.sprite(GAME_WIDTH / 2, PLAYER_START_Y, TextureKeys.Player)`; `.setCollideWorldBounds(true)`; `(this.player.body as Phaser.Physics.Arcade.Body).setSize(PLAYER_HITBOX, PLAYER_HITBOX, true)`; `setDepth(10)`.
  5. 입력: `const kb = this.input.keyboard!;` `this.cursors = kb.createCursorKeys();` `this.wasd = kb.addKeys({ up: 'W', down: 'S', left: 'A', right: 'D' }) as …;`
  6. 충돌 등록:
     - `this.physics.add.overlap(this.playerBullets, this.enemies, this.onBulletHitEnemy, undefined, this);`
     - `this.physics.add.overlap(this.player, this.enemies, this.onPlayerHitEnemy, undefined, this);`
     - `this.physics.add.overlap(this.player, this.enemyBullets, this.onPlayerHitBullet, undefined, this);`
- **`update(_time, delta)`**:
  1. `if (this.run.isOver) return;`
  2. `const dt = Math.min(delta, MAX_FRAME_DELTA_MS); this.run.elapsedMs += dt; const now = this.run.elapsedMs; const diff = getDifficulty(now);`
  3. 배경: `this.starfield.tilePositionY -= STARFIELD_SPEED * dt / 1000;`
  4. 이동: `x = (right||D ? 1 : 0) - (left||A ? 1 : 0)`, `y` 동일. 둘 다 0 아니면 `1/Math.SQRT2` 곱해 대각선 정규화. `this.player.setVelocity(x * PLAYER_SPEED, y * PLAYER_SPEED)`.
  5. 자동 발사: `if (now >= this.run.nextFireAtMs) { this.fireWeapon(); this.run.nextFireAtMs = now + getWeaponSpec(this.run.powerLevel).intervalMs; }` (catch-up while 루프 금지 — 프레임 드랍 후 탄 폭발 방지)
  6. 스폰: `this.run.spawnAccumulatorMs += dt; if (this.run.spawnAccumulatorMs >= diff.spawnIntervalMs) { this.run.spawnAccumulatorMs -= diff.spawnIntervalMs; this.spawnEnemy(diff); }`
  7. 적 사격: 활성 적마다 `if (now >= enemy.getData('nextFireAt')) { this.fireEnemyBullet(enemy, diff.enemyBulletSpeed); enemy.setData('nextFireAt', now + diff.enemyFireIntervalMs); }` — 단, 적 `y < 0`(화면 진입 전)이면 쏘지 않음.
  8. 화면 밖 회수: 세 그룹의 `getChildren()` 순회, `active` 이고 `x < -M || x > GAME_WIDTH + M || y < -M - 40 || y > GAME_HEIGHT + M` 이면 `disableBody(true, true)`. (적은 y=-30 에서 스폰하므로 위쪽 여유 `M + 40`)
  9. 무적 깜빡임: `this.player.setAlpha(isInvincible(this.run.health, now) ? (Math.floor(now / 100) % 2 ? 0.3 : 1) : 1);`
- **`fireWeapon()`**: `spec = getWeaponSpec(this.run.powerLevel)`; 각 `shot` 에 대해 `const b = this.playerBullets.get() as Phaser.Physics.Arcade.Sprite | null; if (!b) return;` → `b.enableBody(true, player.x + shot.offsetX, player.y - 18, true, true);` `b.setRotation(Phaser.Math.DegToRad(shot.angleDeg));` `this.physics.velocityFromAngle(-90 + shot.angleDeg, PLAYER_BULLET_SPEED, b.body!.velocity);`
- **`spawnEnemy(diff)`**: `const e = this.enemies.get() as Sprite | null; if (!e) return;` `x = Phaser.Math.Between(30, GAME_WIDTH - 30)`; `e.enableBody(true, x, -30, true, true); e.setVelocity(0, diff.enemySpeed); e.setData('hp', diff.enemyHp); e.setData('nextFireAt', this.run.elapsedMs + Phaser.Math.Between(400, diff.enemyFireIntervalMs)); e.clearTint();`
- **`fireEnemyBullet(enemy, speed)`**: `get()` 후 `enableBody(true, enemy.x, enemy.y + 14, true, true)`; `(b.body as Arcade.Body).setCircle(4, 1, 1)`; `const angle = Phaser.Math.Angle.Between(enemy.x, enemy.y, player.x, player.y); this.physics.velocityFromRotation(angle, speed, b.body!.velocity);`
- **충돌 콜백** (파라미터 타입은 `Phaser.Types.Physics.Arcade.ArcadePhysicsCallback` 시그니처의 두 객체를 `as Phaser.Physics.Arcade.Sprite` 로 캐스팅):
  - `onBulletHitEnemy(bulletObj, enemyObj)`: **첫 줄에서 `if (!bullet.active || !enemy.active) return;`** (같은 프레임에 한 탄이 두 적과 겹치면 콜백이 두 번 호출됨 → 이미 비활성인 탄이 또 데미지를 주는 버그 방지). `bullet.disableBody(true, true)`; `hp = enemy.getData('hp') - 1`; `hp <= 0` → `this.killEnemy(enemy)`; 아니면 `setData('hp', hp)` + 피격 틴트 `enemy.setTintFill(0xffffff); this.time.delayedCall(50, () => enemy.active && enemy.clearTint());`
  - `killEnemy(enemy)`: `this.run.kills += 1; enemy.disableBody(true, true);` (T04 에서 파워업 드롭 훅 추가 지점 — 메서드로 분리해 둘 것)
  - `onPlayerHitEnemy(_p, enemyObj)`: `if (!enemy.active) return; enemy.disableBody(true, true);` (몸통 박치기 적은 **처치 수에 포함하지 않음**) → `this.damagePlayer()`
  - `onPlayerHitBullet(_p, bulletObj)`: `if (!bullet.active) return; bullet.disableBody(true, true); this.damagePlayer();`
  - **콜백 인자 순서 주의**: `overlap(player, group)` 은 (player, groupMember) 순, `overlap(playerBullets, enemies)` 는 (bullet, enemy) 순.
- **`damagePlayer()`**: `if (this.run.isOver) return; const r = applyHit(this.run.health, this.run.elapsedMs); this.run.health = r.state; if (r.damaged) this.cameras.main.shake(120, 0.008); if (r.dead) this.endRun();`
- **`endRun()`**: `this.run.isOver = true; this.physics.pause(); this.player.setTint(0xff0000).setAlpha(1);` → `this.time.delayedCall(GAME_OVER_DELAY_MS, () => this.scene.start(SceneKeys.GameOver, { kills: this.run.kills, survivalMs: Math.floor(this.run.elapsedMs) } satisfies GameOverData));`
  - `survivalMs` 는 **정수로 내림**(서버 `isValidGameResult` 가 `Number.isInteger` 검사 → 소수면 400).
- **`GameOverScene` (임시)**:
  ```ts
  export interface GameOverData { kills: number; survivalMs: number; fromPending?: boolean }
  ```
  `init(data: GameOverData)` 에서 필드 저장, `create()` 에서 "GAME OVER", `처치 {kills}`, `생존 {formatClock(survivalMs)}`, `점수 {calculateScore(kills, survivalMs)}`(`@shared/scoring`), `Enter: 다시 하기 / ESC: 타이틀` 표시. `kb.once('keydown-ENTER', () => this.scene.start(SceneKeys.Game))`, `kb.once('keydown-ESC', () => this.scene.start(SceneKeys.Title))`. (점수 제출·랭킹은 T05)
- **`TitleScene` 수정**: `'준비 중…'` 을 `'Enter / Space 로 시작'` 으로 바꾸고 `kb.once('keydown-ENTER', start)`, `kb.once('keydown-SPACE', start)` — `start = () => this.scene.start(SceneKeys.Game)`. 두 리스너가 연달아 발화해 씬을 두 번 시작하지 않도록 `create()` 에서 `let started = false;` 를 두고 `start` 첫 줄 `if (started) return; started = true;` 로 가드(`kb.removeAllListeners()` 는 플러그인 내부 리스너까지 지울 수 있어 사용 금지). 조작 안내 텍스트 `'이동: 방향키 / WASD    일시정지: ESC'` 추가.

## Execution Notes (2026-11-25)
- 개발 모드 전용 `window.__SKY_GAME__` 훅을 `main.ts` 에 추가(`import.meta.env.DEV` 가드, 프로덕션 번들에서 제거됨 확인). 로컬 자동 검증(playwright-core + 설치된 Chrome)용.
- 자동 검증 결과: 자동 발사, 이동 속도 300, 대각선 정규화, 화면 경계, WASD, 적 스폰/조준 사격, 무적, 3회 피격 게임오버, 결과 정수화, 재시작 초기화, FPS 60, 페이지 오류 없음.

## Acceptance Criteria
- [ ] Enter 로 게임 시작, 방향키·WASD 로 8방향 이동, 대각선 속도가 직선과 같고 화면 밖으로 못 나감
- [ ] 키 입력 없이도 탄이 250ms 간격으로 자동 발사됨
- [ ] 적이 점점 자주·빠르게 내려오고 플레이어 방향으로 탄을 쏨
- [ ] 적 탄/적 몸통에 맞으면 화면 흔들림 + 1.5초 깜빡임(그동안 추가 피해 없음), 3회 피격 시 0.7초 후 GameOver 화면
- [ ] GameOver 화면의 처치 수/생존 시간/점수가 플레이와 일치하고, Enter 로 재시작 시 처치 수·시간·HP 가 0/0/3 으로 리셋됨
- [ ] 장시간(2분+) 플레이 후에도 FPS 저하 없음(풀 재사용으로 오브젝트 무한 증가 없음)

## Validation
- `npm --prefix app run typecheck` — 오류 없음
- `npm --prefix app test` — 기존 테스트 PASS
- `npm --prefix app run dev` → `http://localhost:5180` 직접 접속(인증 불필요한 화면이므로 SWA 없이 확인 가능) 후 위 Acceptance 항목 수동 확인
- 수동 재시작 검증: 적 5기 처치 후 사망 → Enter → HUD 없이도 GameOver 재진입 시 값이 새 판 기준인지 확인

## Commit Message
```text
feat(app): implement core shooter loop with auto-fire, enemies and HP

Plan: 2026-11-24-vertical-shooter-ranking
Phase: P02-game-client
Task: T03-game-scene-core

- add 8-way keyboard movement with world bounds and small hitbox
- auto-fire by weapon level and spawn aimed-firing enemies by difficulty
- handle collisions, invincibility, game-time based survival and game over
- expose the game instance on window in dev builds only for local checks
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
