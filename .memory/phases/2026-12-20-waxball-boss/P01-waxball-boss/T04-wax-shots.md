# Task: T04 왁뿌볼 공격 레이어 + 껍질 부채탄 · 왁스 방울

## Status: done

## Goal
왁뿌볼이 공격을 차례로 한다.
- **껍질 부채탄**: 분홍 예고선 5줄 뒤에 회전하는 껍질 파편 5개가 두 번(FINAL은 세 번) 퍼진다.
- **왁스 방울**: 방울이 플레이어 x 쪽으로 내려와 멈춘다. 두 번 반짝인 뒤 6조각(FINAL은 8조각)으로 터진다.
- **피해**: 이 공격들은 플레이어에 닿으면 피해를 준다.
- **사라질 때**: 보스가 죽을 때, 골드 페스티벌이 시작될 때, 탄을 지우는 궁극기를 쓸 때 모두 사라진다.
- **나머지 두 공격**(압착파·공): 순서표에는 이미 있다. 그 차례에는 아무것도 하지 않고 기다리기만 한다(T05에서 채움).

## Decision Summary
- [D05, D06](../../../decisions/2026-12-20-waxball-boss.md).
- **WaxShots**: 새 클래스다. 전용 Arcade 그룹(최대 160)과 **게임 시간 기준** 예약 큐(`at(atMs, run, alive?)`)를 가진다. Phaser `time.delayedCall`을 쓰지 않는다. 게임 시간(`run.elapsedMs`)은 일시정지·보스 등장 연출 동안 멈추기 때문이다.
- **충돌 판정**: 플레이어와의 충돌은 처리 함수 하나로 고른다. 파도는 사각형(`playerHitsRect`), 나머지는 원(`playerHitsCircle`)으로 판정한다.
- **크기**: 텍스처는 2x px다. 표시 scale은 `1 / RENDER_SCALE`(0.5)이다.
  - 파편: 68×76 텍스처 → 34×38 world, 판정 반지름 12
  - 방울: 88×116 텍스처 → 44×58 world, 판정 반지름 18

## Implementation

### I01. `app/src/entities/waxShots.ts` (new)

- Related Files:
  - `app/src/entities/waxShots.ts` — new
  - `app/src/logic/waxball.ts` :: `WAXBALL`, `capsuleDrop`, `capsulePulse`, `capsulePieces` — read-only (T02)
  - `app/src/config/keys.ts` :: `TextureKeys.WaxShard`, `TextureKeys.WaxCapsule` — read-only (T03)

#### Details
```ts
import Phaser from 'phaser';
import { TextureKeys } from '../config/keys';
import { RENDER_SCALE } from '../logic/artScale';
import { capsuleDrop, capsulePieces, capsulePulse, WAXBALL } from '../logic/waxball';
import type { Sprite } from './world';

export type WaxShotKind = 'shard' | 'capsule' | 'wave' | 'ball';

export interface WaxShotData {
  kind: WaxShotKind;
  /** rad/s */
  spin: number;
  /** capsule: drop from -> to, starting at startMs; splits into `pieces` after the hold */
  capsule?: { fromX: number; fromY: number; toX: number; toY: number; startMs: number; pieces: number };
}

interface Pending {
  atMs: number;
  run: () => void;
  /** skipped when it turns false (the boss died) */
  alive?: () => boolean;
}

const WAX_DEPTH = 8; // under the boss (9) and the player (10)
const WAX_POOL = 160;
const SPRITE_SCALE = 1 / RENDER_SCALE; // textures are 2x
const SHARD_R = WAXBALL.fan.radius / SPRITE_SCALE; // texture px
const CAPSULE_R = WAXBALL.capsule.radius / SPRITE_SCALE;

/** The waxball's shots: shards, capsules (T04), waves, balls (T05), and attack steps booked on game time. */
export class WaxShots {
  readonly group: Phaser.Physics.Arcade.Group;
  private pending: Pending[] = [];

  constructor(scene: Phaser.Scene) {
    this.group = scene.physics.add.group({ maxSize: WAX_POOL });
  }

  /** runs `run` once game time reaches atMs, unless alive() is false by then */
  at(atMs: number, run: () => void, alive?: () => boolean): void {
    this.pending.push({ atMs, run, alive });
  }

  /** a pooled sprite, reset (pooled sprites keep the last shot's tint / scale / data) */
  protected take(x: number, y: number, key: string, data: WaxShotData): Sprite | null {
    const s = this.group.get(x, y, key) as Sprite | null;
    if (!s) return null;
    s.enableBody(true, x, y, true, true);
    s.setTexture(key).setDepth(WAX_DEPTH).setRotation(0).setAlpha(1).clearTint().setScale(SPRITE_SCALE).setVelocity(0, 0);
    s.setData('wax', data);
    return s;
  }

  fireShard(x: number, y: number, vx: number, vy: number): Sprite | null {
    const s = this.take(x, y, TextureKeys.WaxShard, { kind: 'shard', spin: WAXBALL.fan.spinRadPerS * (vx < 0 ? -1 : 1) });
    if (!s) return null;
    s.setCircle(SHARD_R, s.width / 2 - SHARD_R, s.height / 2 - SHARD_R);
    s.setVelocity(vx, vy);
    return s;
  }

  dropCapsule(fromX: number, fromY: number, toX: number, toY: number, nowMs: number, pieces: number): Sprite | null {
    const s = this.take(fromX, fromY, TextureKeys.WaxCapsule, { kind: 'capsule', spin: 0, capsule: { fromX, fromY, toX, toY, startMs: nowMs, pieces } });
    if (!s) return null;
    s.setCircle(CAPSULE_R, s.width / 2 - CAPSULE_R, s.height / 2 - CAPSULE_R);
    return s;
  }

  /** active shots (of one kind) */
  count(kind?: WaxShotKind): number {
    return (this.group.getChildren() as Sprite[]).filter((s) => s.active && (!kind || (s.getData('wax') as WaxShotData).kind === kind)).length;
  }

  update(nowMs: number, dtMs: number): void {
    const due = this.pending.filter((p) => nowMs >= p.atMs);
    if (due.length) {
      this.pending = this.pending.filter((p) => nowMs < p.atMs);
      for (const p of due) if (p.alive?.() ?? true) p.run();
    }
    const dt = dtMs / 1000;
    for (const s of this.group.getChildren() as Sprite[]) {
      if (!s.active) continue;
      const d = s.getData('wax') as WaxShotData;
      if (d.kind === 'shard') s.rotation += d.spin * dt;
      else if (d.kind === 'capsule') this.updateCapsule(s, d, nowMs);
    }
  }

  private updateCapsule(s: Sprite, d: WaxShotData, nowMs: number): void {
    const c = d.capsule!;
    const C = WAXBALL.capsule;
    const since = nowMs - c.startMs;
    if (since < C.dropMs) {
      const p = capsuleDrop(c.fromX, c.fromY, c.toX, c.toY, since);
      s.setPosition(p.x, p.y);
      return;
    }
    s.setPosition(c.toX, c.toY);
    const hold = since - C.dropMs;
    const pulse = capsulePulse(hold);
    s.setScale(SPRITE_SCALE * (1 + 0.1 * pulse), SPRITE_SCALE * (1 - 0.08 * pulse));
    if (pulse > 0.6) s.setTintFill(0xfff1b8);
    else s.clearTint();
    if (hold < C.holdMs) return;
    s.disableBody(true, true);
    for (const v of capsulePieces(c.pieces)) this.fireShard(c.toX, c.toY, v.vx, v.vy);
  }

  /** everything goes: shots and booked steps */
  clear(): void {
    this.pending = [];
    for (const s of this.group.getChildren() as Sprite[]) if (s.active) s.disableBody(true, true);
  }
}
```

#### 함정
- **pool 재사용**: 이전 탄의 tint·scale·data·velocity가 남아 있다. `take()`가 매번 모두 초기화한다.
- **`setCircle` 단위**: 텍스처 px로 넣는다. 오프셋을 `width/2 − r`로 주어야 원이 그림 가운데에 온다.
- **방울은 velocity 없이 `setPosition`으로 옮긴다.** Arcade는 다음 단계에서 게임 오브젝트 위치를 body로 읽어 간다. velocity를 함께 주면 두 번 움직인다.
- **예약 실행 중에 새 예약이 생길 수 있다.** 그래서 `due`를 먼저 뽑아 `pending`에서 뺀 뒤 실행한다. 배열을 돌면서 고치지 않는다.

### I02. 보스 공격 순서 (`app/src/entities/bossW.ts`)
- Related Files: `entities/bossW.ts` :: `updateBossW`, `startWaxAttack`(new), `shellFan`(new), `waxCapsules`(new) — modify. `logic/boss.ts` :: `bossIntervalFactor` — read-only.
- 파일 전체:
  ```ts
  import { bossIntervalFactor } from '../logic/boss';
  import { capsuleXs, fanVelocity, WAXBALL, waxAttackAt, waxAttackMs, waxDriftBounds, type WaxAttack } from '../logic/waxball';
  import type { Boss } from './boss';
  import type { World } from './world';

  /** Waxball: slow drift; one attack at a time, in the phase's order, then a pause. */
  export function updateBossW(world: World, boss: Boss, _dtMs: number): void {
    const s = boss.sprite;
    const { min, max } = waxDriftBounds();
    if (s.x <= min) boss.patrolDir = 1;
    else if (s.x >= max) boss.patrolDir = -1;
    s.setVelocity(boss.patrolDir * WAXBALL.drift.speed, 0);

    const now = world.now();
    // also after a phase change: Boss.hit() clears the timers
    if (boss.timers.waxNext === undefined) boss.timers.waxNext = now + WAXBALL.firstAttackMs;
    if (now < boss.timers.waxNext) return;
    const phase = boss.health.phase;
    const kind = waxAttackAt(phase, boss.waxIndex);
    boss.waxIndex += 1;
    startWaxAttack(world, boss, kind);
    boss.timers.waxNext = now + (waxAttackMs(kind, phase) + WAXBALL.gapMs[phase]) * bossIntervalFactor(boss.cycle);
  }

  function startWaxAttack(world: World, boss: Boss, kind: WaxAttack): void {
    if (kind === 'fan') shellFan(world, boss);
    else if (kind === 'capsule') waxCapsules(world, boss);
    // 'press' and 'ball': T05 (until then the turn is a pause)
  }

  /** 5 pink lines from the mouth, then volleys of 5 spinning shards along them */
  function shellFan(world: World, boss: Boss): void {
    const F = WAXBALL.fan;
    const now = world.now();
    const o = { x: boss.sprite.x, y: boss.sprite.y + boss.mouthOffsetY };
    const alive = () => boss.alive;
    const fireAt = now + F.telegraphMs;
    for (const a of F.angles) {
      world.hazards.addTelegraph({ x1: o.x, y1: o.y, x2: o.x + Math.sin(a) * F.lineLen, y2: o.y + Math.cos(a) * F.lineLen }, fireAt, alive, F.color);
    }
    for (let j = 0; j < F.volleys[boss.health.phase]; j += 1) {
      world.wax.at(fireAt + j * F.volleyGapMs, () => {
        for (const a of F.angles) {
          const v = fanVelocity(a);
          world.wax.fireShard(o.x, o.y, v.vx, v.vy);
        }
      }, alive);
    }
  }

  /** capsules drop toward the player's x, hang, blink twice and split */
  function waxCapsules(world: World, boss: Boss): void {
    const C = WAXBALL.capsule;
    const phase = boss.health.phase;
    const s = boss.sprite;
    const fromY = s.y + boss.mouthOffsetY;
    for (const x of capsuleXs(world.player.x, C.count[phase])) {
      world.wax.dropCapsule(s.x, fromY, x, fromY + C.dropPx, world.now(), C.pieces[phase]);
    }
  }
  ```
- `logic/boss.ts`에서 `bossIntervalFactor`가 export되어 있는지 확인한다(되어 있음).

### I03. World·GameScene 연결
- Related Files:
  - `entities/world.ts` :: `World` — modify
  - `scenes/GameScene.ts` :: 필드, `create`, `update`, `playerHitsWax`(new), `onPlayerHitWax`(new), `useUltimate`, `onBossDefeated`, `startFestival` — modify
- world.ts:
  - `import type { WaxShots } from './waxShots';`
  - `World`에 `/** the waxball's shots and booked attack steps */ readonly wax: WaxShots;`를 추가한다.
- GameScene:
  - import `WaxShots`.
  - 필드 `private waxShots!: WaxShots;`.
  - `create()`: `this.hazards = new HazardLayer(this);` 다음에 `this.waxShots = new WaxShots(this);`를 둔다. world 리터럴에 `wax: this.waxShots,`를 추가한다.
  - overlap(적 탄 overlap 줄 다음):
    `this.physics.add.overlap(this.player, this.waxShots.group, this.onPlayerHitWax, this.playerHitsWax, this);`
  - 처리 함수(`playerHitsCircle` 아래):
    ```ts
    /** waves are wide bands (box), the rest round */
    private playerHitsWax = (_p: unknown, o: unknown): boolean =>
      ((o as Sprite).getData('wax') as WaxShotData | undefined)?.kind === 'wave' ? this.playerHitsRect(_p, o) : this.playerHitsCircle(_p, o);
    ```
    (`WaxShotData`는 type import)
  - `onPlayerHitWax`(`onPlayerHitBullet` 아래):
    ```ts
    private onPlayerHitWax(_playerObj: unknown, shotObj: unknown): void {
      const shot = shotObj as Sprite;
      if (!shot.active) return;
      // a wave keeps coming down (the hit's invincibility keeps it from hitting every frame)
      if ((shot.getData('wax') as WaxShotData).kind !== 'wave') shot.disableBody(true, true);
      this.damagePlayer();
    }
    ```
  - `update()`: `this.hazards.update(…)` 호출 **바로 앞**에 `this.waxShots.update(now, dt);`를 둔다. 같은 함수의 `now`·`dt` 변수 이름을 따른다. 위의 `this.boss.update(this.world, dt)`가 같은 dt를 쓴다.
  - `recycleOffscreen(this.enemyBullets)` 다음에 `this.recycleOffscreen(this.waxShots.group);`.
  - `useUltimate`: `if (ultClearsBullets(lv)) { … }` 블록 안에 `this.waxShots.clear();`.
  - `onBossDefeated`: `this.bossColliders.forEach(...)` 다음에 `this.waxShots.clear(); // the waxball's shots go with it (the pop covers it)`.
  - `startFestival`: 적 탄 지우는 줄 다음에 `this.waxShots.clear();`.

#### 함정
- **`update` 안의 위치**: 보스 등장 연출 중에는 `physics.pause()`이고 update가 일찍 return할 수 있다. `waxShots.update`는 `boss.update`와 같은 흐름(같은 조기 return 아래)에 두어 연출 중에 예약이 실행되지 않게 한다. 그러려면 `hazards.update`와 같은 블록에 둔다.
- **파도**: 닿아도 사라지지 않는다. 대신 플레이어의 피격 무적 시간이 연속 피해를 막는다. `damagePlayer` → `applyHit`가 무적을 검사한다.

### I04. e2e (`app/e2e/boss-waxball.mjs`에 추가)
- Related Files: `app/e2e/boss-waxball.mjs` — modify
- 체크 1(등장) 바로 뒤: `await t.game((s) => { s.boss.timers.waxNext = 1e12; return 1; });`. 이렇게 공격을 멈춘다. 등장 중에는 `updateBossW`가 돌지 않으므로 값이 유지된다. 4단계의 페이즈 변화가 timers를 비우면 다시 시작된다.
- 도우미: `const wax = (k) => t.game((s, a) => s.waxShots.count(a ?? undefined), k ?? null);`
- 체크 3('chips are gone') 다음, 체크 4(50%) 앞에 추가한다:
  1. **파편 피해**:
     - `s.run.health = { ...s.run.health, invincibleUntilMs: 0, shield: false }`로 무적을 끄고 hp를 기억한다.
     - `s.waxShots.fireShard(s.player.x, s.player.y - 30, 0, 200)` → 250ms.
     - `'a wax shard hurts the player and is gone'`: hp가 1 줄었고 `count('shard') === 0`.
     - 그 뒤 `invincibleUntilMs = 1e12`로 되돌린다.
  2. **부채탄**:
     - `s.waxShots.clear(); s.boss.waxIndex = 0; s.boss.timers.waxNext = s.run.elapsedMs;` → 150ms.
     - `'shell fan: 5 pink lines first'`: `s.hazards.telegraphs.length === 5`, 파편 0.
     - 800ms(누적 950) → `'then 5 spinning shards'`: shard 5, 회전값이 0이 아닌 파편이 있다. 스크린샷 `waxball-fan.png`.
     - 550ms 더 → `'a second volley (10)'`: shard ≥ 9(먼저 나간 것이 화면 밖으로 나갔을 수 있다).
  3. **방울**:
     - `s.waxShots.clear(); s.boss.timers.waxNext = s.run.elapsedMs;`(waxIndex는 이제 1 → capsule) → 600ms.
     - `'capsule: one drops toward the player'`: capsule 1, 그 y가 출발점(boss.y+40)과 도착점(+170) 사이.
     - 900ms 더(누적 1500): 도착점 ±2에서 멈춰 있다(`'it hangs 170px below the mouth at the player x'`). x는 `clamp(player.x, 60, 660)` ±2. 스크린샷 `waxball-capsule.png`.
     - 800ms 더(누적 2300): `'after two blinks it splits into 6 shards'`: capsule 0, shard 6. 스크린샷 `waxball-split.png`.
  4. **공격 다시 멈춤**: `s.waxShots.clear(); s.boss.timers.waxNext = 1e12;`.
- 체크 5(죽음) 직전:
  - `s.boss.timers.waxNext = s.run.elapsedMs`로 공격을 하나 시작하고 200ms 기다린다.
  - 그 뒤의 처치 체크에 조건 `s.waxShots.count() === 0`을 더한다. 체크 이름 끝에 `', its shots vanish'`를 붙인다.

## Acceptance Criteria
- [ ] 부채탄: 예고선 5줄 → 회전 파편 5개 × 2(FINAL 3). 방울: 내려와 멈춤 → 두 번 반짝임 → 6조각(FINAL 8). P2·FINAL은 방울 2개.
- [ ] 파편·방울에 닿으면 피해를 받고, 닿은 탄은 사라진다.
- [ ] 보스 처치·골드 페스티벌·탄 지우는 궁극기에서 왁뿌볼 탄과 예약이 모두 사라진다.
- [ ] 다른 보스와 다른 e2e는 그대로다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run && npm run build` — 통과.
- `node app/e2e/run-all.mjs boss-waxball boss-gunship boss-fortress ultimate finale`, 이어서 전체. 무작위 의존 체크는 단독으로 다시 돌린다.
- 결과 이미지:
  - `waxball-fan`, `waxball-capsule`, `waxball-split`에서 world x 0~720, y 0~560을 잘라 가로로 붙인다. 각 칸 아래에 이름(부채탄 / 방울 정지 / 분열)을 적는다.
  - 파일: `design-assets/waxball-t04.png`. `open`.

## Commit Message
```text
feat(boss): waxball shell fan and wax capsule attacks

Plan: 2026-12-20-waxball-boss
Phase: P01-waxball-boss
Task: T04-wax-shots

- WaxShots: the waxball's own shot group with steps booked on game time;
  shots hurt the player, and vanish with the boss, the festival or a
  bullet-clearing ultimate
- Attacks in turn per phase: the shell fan (5 pink lines, spinning shards)
  and wax capsules that hang, blink twice and split
```

## 실행 중 바뀐 점
- `waxball-fan.png` 스크린샷을 체크 시점(발사 후 100ms)보다 300ms 뒤로 옮겼다. 그 시점에는 파편이 아직 보스 그림(depth 9) 아래에 가려져 사진에 보이지 않는다. 체크 자체는 그대로다.
- 검증 중 `ultimate`의 "time charges ~1%/s"가 한 번 실패했다(알려진 무작위 실패). 단독으로 다시 돌려 통과했다.

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 5b4f8c5
