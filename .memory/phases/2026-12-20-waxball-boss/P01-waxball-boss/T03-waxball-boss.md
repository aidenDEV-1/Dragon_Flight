# Task: T03 보스 순서 A→W→B, 왁뿌볼 보스의 모습·피격·죽음

## Status: done

## Goal
2차 보스(사이클 1)로 왁뿌볼이 나온다(이름 "왁뿌볼", 525 HP).
- **모습**: HP가 줄수록 5장 그림이 이어서 섞이고 공이 점점 납작해진다.
- **피격**: 피 대신 왁스 조각 6개가 짧게 튀었다 사라지고, 공이 순간 눌린다. 75/50/25%를 넘을 때 왁스 조각 24개가 원형으로 터진다.
- **죽음**: 450ms 동안 납작하게 압축되며 떨리고 깜빡인 뒤 펑 터진다(섬광, 고리, 4조각, 조각 90개). 동전은 펑 순간에 떨어진다.
- **3차 보스**(사이클 2): 용 + 요새 패턴이다. 1차·3차 용은 지금처럼 피가 난다.
- **공격**: 이 Task의 왁뿌볼은 좌우로 천천히 움직이기만 한다. 공격은 T04·T05에서 넣는다.

## Decision Summary
- [D01, D02, D03, D04, D07](../../../decisions/2026-12-20-waxball-boss.md).
- **그리는 방식**: 왁뿌볼은 물리 스프라이트(판정용, `setVisible(false)`) 위에 그림 두 장(`waxImages[0]` = lo, `[1]` = hi)을 따로 얹어 그린다. 찌그러짐을 그림에만 적용해 물리 판정 원(반지름 92)이 흔들리지 않게 하기 위해서다.
- **그림 파일이 없을 때**(공개 저장소·GitHub Pages): 그려서 만든 `boss-w`(424×424 텍스처) 한 장을 두 이미지에 똑같이 쓴다.

## Implementation

### I01. 키·텍스처 (`app/src/config/keys.ts`, `app/src/scenes/BootScene.ts`)

- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys`, `WAX_FRAME_KEYS`(new) — modify
  - `app/src/scenes/BootScene.ts` :: `WAX_URLS`(new), `TEXTURES`(항목 2개 추가), `preload` — modify

#### Details
- `TextureKeys`에 추가한다(BossDragonDead 아래):
  ```ts
  BossW: 'boss-w', // drawn waxball (no art files)
  BossWax1: 'boss-waxball-1',
  BossWax2: 'boss-waxball-2',
  BossWax3: 'boss-waxball-3',
  BossWax4: 'boss-waxball-4',
  BossWax5: 'boss-waxball-5',
  WaxChip: 'wax-chip',
  WaxShard: 'wax-shard',
  WaxCapsule: 'wax-capsule',
  WaxWave: 'wax-wave',
  ```
- `BOSS_BLOOD_KEYS` 아래:
  ```ts
  /** waxball HP stages 100/75/50/25/0% (gitignored app/src/assets/boss/waxball-1..5.png) */
  export const WAX_FRAME_KEYS = [TextureKeys.BossWax1, TextureKeys.BossWax2, TextureKeys.BossWax3, TextureKeys.BossWax4, TextureKeys.BossWax5] as const;
  ```
- BootScene(`BOSS_BLOOD_URLS` 아래):
  ```ts
  /** waxball stages (gitignored: a real face); used only when all 5 exist, else the drawn ball */
  const WAX_URLS: string[] = Object.entries(
    import.meta.glob('../assets/boss/waxball-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>,
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, url]) => url);
  ```
- `preload()`(BOSS_BLOOD 줄 다음):
  ```ts
  if (WAX_URLS.length === WAX_FRAME_KEYS.length) WAX_FRAME_KEYS.forEach((key, i) => this.load.image(key, WAX_URLS[i]));
  this.load.image(TextureKeys.WaxShard, `${base}wax-shard.png`);
  this.load.image(TextureKeys.WaxCapsule, `${base}wax-capsule.png`);
  this.load.image(TextureKeys.WaxWave, `${base}wax-wave.png`);
  ```
  (import에 `WAX_FRAME_KEYS` 추가)
- `TEXTURES` 배열(BossB 항목 다음)에 두 항목을 추가한다:
  ```ts
  {
    // drawn waxball: same 424x424 texture px as the art, so every size / hit number is shared
    key: TextureKeys.BossW,
    density: RENDER_SCALE,
    width: 212,
    height: 212,
    draw: (g) => {
      const c = 106;
      const r = 100;
      g.fillStyle(0xf28aa8).fillCircle(c, c, r);
      g.fillStyle(0xf6c453).slice(c, c, r, Phaser.Math.DegToRad(-90), 0, false).fillPath();
      g.fillStyle(0x8ec5e8).slice(c, c, r, Phaser.Math.DegToRad(90), Phaser.Math.DegToRad(180), false).fillPath();
      g.fillStyle(0xfbe3d3).fillEllipse(c, c + 6, 120, 140);
      g.fillStyle(0xffffff, 0.35).fillCircle(c - 45, c - 50, 18);
    },
  },
  {
    // white wax chip (tinted pink / yellow / blue by the emitters)
    key: TextureKeys.WaxChip,
    density: RENDER_SCALE,
    width: 6,
    height: 5,
    draw: (g) => {
      g.fillStyle(0xffffff).fillPoints([{ x: 1, y: 0 }, { x: 5, y: 1 }, { x: 6, y: 4 }, { x: 2, y: 5 }, { x: 0, y: 2 }], true);
    },
  },
  ```

### I02. 보스 종류·순서 (`app/src/logic/boss.ts`, `app/src/logic/bossArt.ts`)
- Related Files: `logic/boss.ts` :: `BossKind`, `BOSS_NAMES`, `bossKindForCycle`; `logic/bossArt.ts` :: `BOSS_ART.displayWidth`, `FALLBACK_MOUTH_Y` — modify
- 변경 내용:
  ```ts
  export type BossKind = 'A' | 'B' | 'W';
  export const BOSS_NAMES: Record<BossKind, string> = { A: '포격함', B: '요새', W: '왁뿌볼' };
  /** 1st gunship (dragon), 2nd waxball, 3rd fortress (dragon); later cycles (finale off, e2e only) repeat */
  const BOSS_ORDER: readonly BossKind[] = ['A', 'W', 'B'];
  export function bossKindForCycle(cycle: number): BossKind {
    const n = BOSS_ORDER.length;
    return BOSS_ORDER[((Math.trunc(cycle) % n) + n) % n];
  }
  ```
- bossArt.ts: `displayWidth: { A: 240, B: 200, W: 210 }`. 용 그림은 A·B만 쓰고, W는 타입을 채우기 위한 값이다. `FALLBACK_MOUTH_Y`는 `{ A: 31, B: 0, W: 40 }`.
- `test/logic/boss.test.ts`의 첫 테스트를 `'rotates gunship, waxball, fortress by cycle'`로 바꾸고, 기대값을 `[0..5].map(bossKindForCycle)` → `['A','W','B','A','W','B']`로 한다.

### I03. 보스 엔티티 (`app/src/entities/boss.ts`)
- Related Files: `entities/boss.ts` :: `Boss` — modify. `entities/bossW.ts` — new.
- import 추가: `WAX_FRAME_KEYS`(from `'../config/keys'`), `pressSquash, squishAmount, WAXBALL, waxballScale, waxFrameBlend, waxScale` from `'../logic/waxball'`, `updateBossW` from `'./bossW'`.
- 필드 추가:
  ```ts
  /** waxball: the two stage images drawn over the (hidden) physics sprite, [lo, hi]; empty for the dragons */
  readonly waxImages: Phaser.GameObjects.Image[] = [];
  /** waxball: the 5 stage images exist (false = the drawn ball) */
  readonly waxArt: boolean = false;
  /** waxball: game time of the last hit squeeze */
  squishAtMs = -Infinity;
  /** waxball: game time the press attack started its squash (T05), null = none */
  pressAtMs: number | null = null;
  /** waxball: attacks started so far (T04 rotation) */
  waxIndex = 0;
  private readonly now: () => number;
  ```
- 생성자 변경:
  - `this.now = () => world.now();`
  - `this.dragon = kind !== 'W' && world.scene.textures.exists(TextureKeys.BossDragon);`
  - `W`일 때 분기(기존 key 결정 앞):
    ```ts
    if (kind === 'W') {
      this.waxArt = WAX_FRAME_KEYS.every((k) => world.scene.textures.exists(k));
      const key = this.waxArt ? WAX_FRAME_KEYS[0] : TextureKeys.BossW;
      this.sprite = world.scene.physics.add.sprite(GAME_WIDTH / 2, BOSS.startY, key);
      const k = waxballScale();
      this.sprite.setDepth(9).setScale(k).setVisible(false);
      const body = this.sprite.body as Phaser.Physics.Arcade.Body;
      body.setImmovable(true);
      const half = WAXBALL.textureSize / 2;
      const r = WAXBALL.hitRadius / k; // texture px (Arcade scales it)
      body.setCircle(r, half - r, half - r);
      for (let i = 0; i < 2; i += 1) this.waxImages.push(world.scene.add.image(this.sprite.x, this.sprite.y, key).setDepth(9).setScale(k));
      world.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncWax, this);
    } else { …existing dragon / drawn branch… }
    ```
    `readonly sprite`를 두 갈래에서 대입한다. TS가 "할당 전 사용"을 막으면 key·scale 계산을 갈래 안으로 옮긴다. 기존 줄(`this.sprite = …`, `setDepth/setScale`, body 설정)은 else 갈래로 들어간다.
  - `mouthOffsetY`: `kind === 'W' ? WAXBALL.mouthOffsetY : this.dragon ? bossMouthOffsetY(kind) : FALLBACK_MOUTH_Y[kind]`.
  - 입장 속도(`setVelocity(0, …)`)와 `this.scene` 대입은 공통으로 둔다. 얼굴 피 오버레이는 dragon일 때만이라 그대로다.
- 메서드 추가:
  ```ts
  /** waxball: the two stage images follow the sprite; blend from the hp ratio, flatten / squeeze / press scale, invulnerable blink */
  private syncWax(): void {
    if (!this.alive || this.waxImages.length === 0) return;
    const now = this.now();
    const { lo, hi, t } = waxFrameBlend(this.health.hp, this.health.maxHp);
    const keyOf = (i: number) => (this.waxArt ? WAX_FRAME_KEYS[i] : TextureKeys.BossW);
    const press = this.pressAtMs === null ? 0 : pressSquash(now - this.pressAtMs);
    const s = waxScale(this.health.hp, this.health.maxHp, squishAmount(now - this.squishAtMs), press);
    const k = waxballScale();
    const a = this.sprite.alpha;
    const [loImg, hiImg] = this.waxImages;
    loImg.setTexture(keyOf(lo)).setPosition(this.sprite.x, this.sprite.y).setScale(k * s.sx, k * s.sy).setAlpha(a);
    hiImg.setTexture(keyOf(hi)).setPosition(this.sprite.x, this.sprite.y).setScale(k * s.sx, k * s.sy).setAlpha(a * t);
  }

  /** waxball: a hit squeezes the ball (at most every squish.everyMs) */
  squish(nowMs: number): void {
    if (nowMs - this.squishAtMs >= WAXBALL.squish.everyMs) this.squishAtMs = nowMs;
  }

  /** waxball: the stage image that shows most now (the death crush starts from it) */
  waxFrameKey(): string {
    const { lo, hi, t } = waxFrameBlend(this.health.hp, this.health.maxHp);
    const i = t >= 0.5 ? hi : lo;
    return this.waxArt ? WAX_FRAME_KEYS[i] : TextureKeys.BossW;
  }
  ```
- `update()` switch에 `case 'W': updateBossW(world, this, dtMs); break;`를 추가한다.
- `destroy()`: `this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncWax, this); this.waxImages.forEach((img) => img.destroy()); this.waxImages.length = 0;`를 추가한다.
- `hitShape()`와 `facePoint()`는 그대로다. W는 `dragon === false`라 hitShape는 null(body 원 판정)이고, facePoint는 스프라이트 중심이다.
- 새 파일 `app/src/entities/bossW.ts`:
  ```ts
  import { WAXBALL, waxDriftBounds } from '../logic/waxball';
  import type { Boss } from './boss';
  import type { World } from './world';

  /** Waxball: slow drift around the centre (attacks: T04 / T05). */
  export function updateBossW(_world: World, boss: Boss, _dtMs: number): void {
    const s = boss.sprite;
    const { min, max } = waxDriftBounds();
    if (s.x <= min) boss.patrolDir = 1;
    else if (s.x >= max) boss.patrolDir = -1;
    s.setVelocity(boss.patrolDir * WAXBALL.drift.speed, 0);
  }
  ```
  (`noUnusedParameters`가 켜져 있어 쓰지 않는 인자는 `_`로 시작한다. T04에서 `world`를 쓰게 되면 이름을 바꾼다.)

### I04. GameScene: 피격·단계·죽음·판정 (`app/src/scenes/GameScene.ts`)
- Related Files: `GameScene` :: 필드, `create`, `playerHitsBoss`, `onBulletHitBoss`, `onBossDamaged`, `onBossDefeated`, `popWaxball`(new), `waxPop`(new) — modify
- import: `import { crushScale, WAXBALL, waxballScale, waxScale } from '../logic/waxball';`
- 필드: `private waxChips!: ParticleEmitter;`, `private waxBurst!: ParticleEmitter;`(타입은 기존 `bloodBurst`와 같은 `Phaser.GameObjects.Particles.ParticleEmitter`).
- create(`bloodDrip` 만든 뒤):
  ```ts
  const C = WAXBALL.chips;
  const chipTint = [...WAXBALL.colors];
  // wax chips: tiny and gone fast, no gravity (they must not look like the boss's shots)
  this.waxChips = this.add
    .particles(0, 0, TextureKeys.WaxChip, {
      speed: { min: C.speedMin, max: C.speedMax }, angle: { min: 0, max: 360 },
      lifespan: { min: C.lifeMinMs, max: C.lifeMaxMs },
      scale: { start: ENEMY_SPRITE_SCALE * 1.2, end: ENEMY_SPRITE_SCALE * 0.4 }, alpha: { start: 1, end: 0 },
      rotate: { min: 0, max: 360 }, tint: chipTint, emitting: false, maxAliveParticles: 120,
    })
    .setDepth(SPRAY.depth);
  this.waxBurst = this.add
    .particles(0, 0, TextureKeys.WaxChip, {
      speed: { min: 120, max: C.burstSpeedMax }, angle: { min: 0, max: 360 }, lifespan: C.burstLifeMs, gravityY: C.burstGravityY,
      scale: { start: ENEMY_SPRITE_SCALE * 1.6, end: ENEMY_SPRITE_SCALE * 0.4 }, alpha: { start: 1, end: 0 },
      rotate: { min: 0, max: 360 }, tint: chipTint, emitting: false, maxAliveParticles: 260,
    })
    .setDepth(SPRAY.depth);
  ```
- `playerHitsBoss`: `if (!shape) return this.boss?.kind === 'W' ? this.playerHitsCircle(_p, o) : this.playerHitsRect(_p, o);`
- `onBulletHitBoss`: `this.hitSpark(...)` 다음의 피 두 덩어리(`this.blood.explode(...)`와 face spurt `if`)를 아래처럼 감싼다:
  ```ts
  if (this.boss.kind === 'W') {
    this.waxChips.explode(WAXBALL.chips.hit, bullet.x, bullet.y);
    this.boss.squish(now);
  } else {
    // …existing blood spray + face spurt, unchanged…
  }
  ```
- `onBossDamaged`의 `if (this.boss?.updateFace()) { … }` 안: `if (this.boss.kind === 'W') this.waxBurst.explode(WAXBALL.chips.stage, this.boss.sprite.x, this.boss.sprite.y); else { …existing bloodBurst… }`. 카메라 흔들기는 공통이다.
- `onBossDefeated`:
  - `this.dropCoins(this.boss.sprite.x, …)` 줄을 바꾼다:
    ```ts
    const bx = this.boss.sprite.x;
    const by = this.boss.sprite.y;
    // the waxball's coins come out with the pop
    if (this.boss.kind === 'W') this.time.delayedCall(WAXBALL.pop.crushMs, () => this.dropCoins(bx, by, COIN.bossCount, true));
    else this.dropCoins(bx, by, COIN.bossCount, true);
    ```
  - `this.shatterBoss(this.boss);`를 바꾼다: `if (this.boss.kind === 'W') this.popWaxball(this.boss); else this.shatterBoss(this.boss);`. 반드시 `this.boss.destroy()` **앞**이어야 한다(그림 키와 위치를 읽는다).
- 새 메서드:
  ```ts
  /** Waxball death: the last stage is crushed flat (trembling, blinking white), then pops. */
  private popWaxball(boss: Boss): void {
    const P = WAXBALL.pop;
    const x = boss.sprite.x;
    const y = boss.sprite.y;
    const k = waxballScale();
    const flat = waxScale(0, 1, 0, 0); // fully flattened at 0% hp
    const img = this.add.image(x, y, boss.waxFrameKey()).setDepth(9).setScale(k * flat.sx, k * flat.sy).setData('waxPop', true);
    this.tweens.addCounter({
      from: 0, to: P.crushMs, duration: P.crushMs,
      onUpdate: (tw) => {
        const ms = tw.getValue() ?? 0;
        const c = crushScale(ms);
        img.setScale(k * flat.sx * c.sx, k * flat.sy * c.sy).setX(x + Phaser.Math.Between(-1, 1) * P.tremblePx * c.k);
        if (c.k >= P.blinkFrom && Math.floor(ms / P.blinkMs) % 2 === 1) img.setTintFill(0xffffff);
        else img.clearTint();
      },
      onComplete: () => this.waxPop(img, x, y),
    });
  }

  /** the pop: flash, shock ring, 4 shell pieces, a big wax burst */
  private waxPop(img: Phaser.GameObjects.Image, x: number, y: number): void {
    const P = WAXBALL.pop;
    const tex = img.texture;
    const src = tex.getSourceImage() as { width: number; height: number };
    const kx = img.scaleX;
    const ky = img.scaleY;
    img.destroy();
    const flash = this.add.circle(x, y, 40, 0xffffff, 0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(12);
    this.tweens.add({ targets: flash, scale: 3.5, alpha: 0, duration: P.flashMs, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
    const ring = this.add.circle(x, y, P.ringR / 5).setStrokeStyle(6, 0xfff0f6, 0.9).setDepth(12);
    this.tweens.add({ targets: ring, scale: 5, alpha: 0, duration: P.ringMs, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    for (const p of gridPieces(src.width, src.height)) {
      const frame = `pop-${p.name}`;
      if (!tex.has(frame)) tex.add(frame, 0, p.x, p.y, p.w, p.h);
      const dx = p.x + p.w / 2 - src.width / 2;
      const dy = p.y + p.h / 2 - src.height / 2;
      const piece = this.physics.add.image(x + dx * kx, y + dy * ky, tex.key, frame).setScale(kx, ky).setDepth(SHATTER.depth);
      piece.setData('bossPiece', true);
      const l = pieceLaunch(dx, dy, Math.random);
      const body = piece.body as Phaser.Physics.Arcade.Body;
      body.setVelocity(l.vx * P.pieceSpeedMul, l.vy * P.pieceSpeedMul);
      body.setGravityY(SHATTER.gravityY);
      body.setAngularVelocity(l.spinDeg);
      body.setAllowGravity(true);
      this.tweens.add({ targets: piece, alpha: 0, delay: SHATTER.fadeFromMs, duration: SHATTER.lifeMs - SHATTER.fadeFromMs, onComplete: () => piece.destroy() });
    }
    this.waxBurst.explode(WAXBALL.chips.pop, x, y);
    this.cameras.main.shake(P.shakeMs, P.shakeIntensity);
  }
  ```

#### 함정
- **피가 나오는 경로를 모두 막아야 한다.** 피는 세 곳에서 나온다: 피격(`onBulletHitBoss`), 단계 상승(`onBossDamaged`), 턱 피(update의 drip). drip은 `boss.dragon` 조건이라 W에서 자동으로 꺼진다. 나머지 두 곳을 분기한다.
- **`dragon` 판정**: 용 그림 파일이 있으면 지금은 모든 보스가 `dragon === true`다. W를 빼지 않으면 왁뿌볼에 용 판정 모양과 얼굴 피가 붙는다.
- **판정 원**: 반지름은 텍스처 px로 `setCircle`한다. 스프라이트 scale이 곱해져 world 92가 된다. 그림 이미지(`waxImages`)는 물리와 무관하다. 그래서 찌그러져도 판정이 흔들리지 않는다.
- **동전 delayedCall**: Scene 시간 기준이다. 일시정지(PauseScene)하면 Scene 시간도 멈춘다. scene이 다시 시작되면 함께 정리된다.

### I05. e2e
- Related Files: `app/e2e/boss-cycle.mjs`, `app/e2e/boss-fortress.mjs` — modify. `app/e2e/boss-waxball.mjs` — new. `app/e2e/run-all.mjs` — modify.
- **boss-cycle.mjs**:
  - 두 곳의 `kind === 'B'`를 `'W'`로 바꾼다.
  - 체크 이름: `'2nd boss (waxball) comes 40s after the 1st kill'`, `'cycle-1 waxball spawns 40s after the late kill'`.
  - 주석 "(fortress)"를 "(waxball)"로 바꾼다.
- **boss-fortress.mjs**(요새는 이제 사이클 2):
  - import에 `setTime` 추가.
  - 첫 `t.game` 줄을 바꾼다:
    `await t.game((s) => { s.run.spawnAccumulatorMs = -1e12; s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12; return 1; }); await setTime(t, 434500, 434000);`
  - 이어서 기존 `await t.sleep(1000);`. 사이클 2의 보스 시각은 360000 + 75000 = 435000이다.
  - 체크 `'cycle 3 boss is the fortress (700 HP)'`: `b.kind === 'B' && b.max === 700 && b.label.startsWith('요새')`.
  - 마지막 체크 `'cycle 4: gunship returns with 875 HP'`: `c3.kind === 'A' && c3.max === 875 && c3.cycle === 3`.
- **boss-waxball.mjs**(new). 1행 주석: `// Waxball boss (2nd): stage blend and flattening, wax chips instead of blood, crushed flat then pops on death.`
  ```js
  import { open, OUT, setTime } from './lib.mjs';
  const t = await open();
  await t.start();
  await t.game((s) => { s.run.spawnAccumulatorMs = -1e12; s.run.health.invincibleUntilMs = 1e12; s.run.nextFireAtMs = 1e12; return 1; });
  await setTime(t, 254500, 254000); // cycle 1: boss at 180000 + 75000
  await t.sleep(1000);
  ```
  체크(순서대로):
  1. `'2nd boss is the waxball (525 HP), drawn by two stage images over a hidden circle body'`:
     - kind 'W', maxHp 525, bossBar label이 '왁뿌볼'로 시작
     - `sprite.visible === false`, `waxImages.length === 2`
     - `waxImages[0].texture.key`가 'boss-waxball-1' 또는 'boss-w'
     - `Math.round(waxImages[0].displayWidth) === 210`(100% hp: 납작 배율 1)
     - `sprite.body.isCircle`, `Math.round(sprite.body.halfWidth) === 92`
     - 스크린샷 `waxball-spawn.png`
  2. 입장 2.2초를 기다린다. `s.player.setPosition(s.boss.sprite.x, 650); s.run.nextFireAtMs = 0` → 250ms.
     - `'hits throw short wax chips (no blood) and squeeze the ball'`: `waxChips.getAliveParticleCount() > 0`, `blood.getAliveParticleCount() === 0`, `run.elapsedMs - boss.squishAtMs < 400`, hp < max.
     - 스크린샷 `waxball-hit.png`.
  3. 사격 중지(`nextFireAtMs = 1e12`, 날아가던 플레이어 탄 disable) → 400ms → `'the chips are gone within 0.4s'`: waxChips 살아 있는 수 0.
  4. `s.damageBoss(s.boss.health.hp - s.boss.health.maxHp * 0.5, s.run.elapsedMs, true)` → 80ms.
     - `'50% hp: stage 3 image, flatter, a round chip burst'`:
       - waxImages[0] 키가 'boss-waxball-3' 또는 'boss-w'
       - `waxImages[0].scaleY < waxImages[0].scaleX`
       - `waxBurst.getAliveParticleCount() > 0`
     - 스크린샷 `waxball-half.png`.
  5. 처치 직전 `coins.countActive(true)`를 기억한 뒤 `s.onBossDamaged(s.boss.hit(99999, s.run.elapsedMs, true))` → 300ms.
     - `'death: crushed flat first (no coins yet)'`:
       - `boss === null`
       - `children.list`에 `getData('waxPop')` 이미지가 있다
       - 그 `scaleX / scaleY > 1.5`
       - 동전 수가 그대로
     - 스크린샷 `waxball-crush.png`.
  6. 300ms 더 기다린다(처치 후 600ms).
     - `'then it pops: no crushed image, 4 shell pieces, a wax burst, coins drop'`:
       - waxPop 이미지 없음
       - `bossPiece` 4개
       - `waxBurst.getAliveParticleCount() >= 40`
       - 동전 수가 늘었다
     - 스크린샷 `waxball-pop.png`.
  7. `await t.finish();`
- **run-all.mjs**: suites에서 `'boss-gunship'` 다음에 `'boss-waxball'`를 넣는다.

## Acceptance Criteria
- [ ] 보스 순서: 1차 용(포격함), 2차 왁뿌볼, 3차 용(요새). 체력 350 / 525 / 700.
- [ ] 왁뿌볼은 HP에 따라 5장 그림이 이어서 섞이고 점점 납작해진다. 맞으면 눌리고, 피 없이 왁스 조각이 짧게 튄다.
- [ ] 죽으면 납작하게 압축된 뒤 펑 터진다. 동전은 펑 순간에 나온다.
- [ ] 1차·3차 용 보스의 피·조각 죽음은 그대로다(boss-gunship e2e 통과).
- [ ] 그림 파일이 없을 때도 그린 공으로 같은 동작을 한다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run && npm run build` — 통과.
- BootScene이 바뀌었으므로 dev 서버를 다시 켠다. 그다음 `node app/e2e/run-all.mjs boss-waxball boss-cycle boss-fortress boss-gunship finale`를 돌리고, 이어서 전체를 돌린다.
  - 무작위 의존 체크(ultimate "time charges ~1%/s", dash cooldown, enemies "100s has defender")는 원래 가끔 실패한다. 실패하면 그 묶음만 단독으로 다시 돌린다.
- 그림 파일이 없을 때도 확인한다: `app/src/assets/boss/waxball-*.png`를 잠시 다른 곳으로 옮기고 dev 서버를 재시작한 뒤 `boss-waxball`만 돌린다(그린 공 'boss-w'로 통과). 끝나면 파일을 되돌리고 dev 서버를 다시 켠다.
- 결과 이미지:
  - `waxball-spawn`, `waxball-hit`, `waxball-half`, `waxball-crush`, `waxball-pop` 5장에서 보스 주변(world x 140~580, y 0~330)을 잘라 가로로 붙인다. 각 칸 아래에 이름(등장 / 피격 / 50% / 압축 / 펑)을 적는다.
  - 파일: `design-assets/waxball-t03.png`. `open`.

## Commit Message
```text
feat(boss): the waxball is the 2nd boss, the fortress dragon the 3rd

Plan: 2026-12-20-waxball-boss
Phase: P01-waxball-boss
Task: T03-waxball-boss

- Boss order gunship dragon -> waxball -> fortress dragon (A, W, B)
- The waxball blends its 5 HP stages and flattens as it loses HP; hits throw
  short wax chips (no blood) and squeeze it
- On death it is crushed flat, then pops (flash, ring, shell pieces, wax
  burst) and drops its coins with the pop
```

## 실행 중 바뀐 점
- 3차 보스(요새 드래곤) 체력 600: 사용자 요청. `bossMaxHp`가 `BOSS_HP = [350, 525, 600]` 표를 먼저 보고, 4번째 보스부터는 기존 공식(875…)을 쓴다.
- `e2e/combat.mjs`: 9·10단계가 "사이클 1 = 요새, 사이클 2 = 건쉽"을 가정하고 있어 사이클 2(434500)·3(614500)으로 옮겼다. 계획에서 빠졌던 파일.
- `e2e/boss-waxball.mjs` 피격 대기 250 → 900ms: 총알이 보스까지 닿기 전에 검사하고 있었다.
- `test/logic/bossArt.test.ts`: `FALLBACK_MOUTH_Y`에 W: 40 추가 반영.
- 왁뿌볼 그림(waxball-*.png)을 치운 채로도 boss-waxball e2e가 'boss-w' 대체 텍스처로 통과하는 것을 확인했다.

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: b94c6c0
