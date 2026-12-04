# Task: T03 약한 히트 스파크 · 통합 검증

## Status: done

## Goal
내 탄(볼트, 초승달, 펫 유도탄)이 적이나 보스에게 **실제로 피해를 준 순간**, 맞은 자리에서 탄 색의 작은 불티 3개가 위쪽 부채꼴로 튀었다가 0.18초 안에 사라지게 한다.

저격형(무적)과 등장 중인 보스에서는 생기지 않는다. 마지막으로 12개 e2e 스위트와 FPS를 검증해 T01~T03을 마무리한다.

## Decision Summary
- D07: 3×3 흰 점 텍스처를 ADD 블렌드로 그린다. 3개가 각도 210°~330°(위쪽), 속도 60~140px/s, 수명 120~180ms로 튀며 크기 1→0, alpha 0.9→0으로 사라진다.
  - 색마다 ParticleEmitter 1개(`emitting:false`, `maxAliveParticles: 90`, depth 12)를 두고 `explode(3, x, y)`로 터뜨린다.
  - 저격형은 overlap processCallback이 이미 막는다. 등장 중인 보스는 `isEntering` 반환 뒤에 호출해 제외한다.
- 선행 조건: T01 완료. `app/src/config/crescent.ts`의 `CRESCENT_STYLES`, `isCrescentLook`이 있어야 한다. T02의 `app/src/logic/effects.ts`도 있어야 하며, 이 Task가 같은 파일에 상수를 추가한다.

## Implementation

### I01. 순수 상수
- Related Files:
  - `app/src/logic/effects.ts` :: `HIT_SPARK`; modify (T02가 만든 파일에 추가)
#### Details
- ```ts
  export const HIT_SPARK = {
    count: 3,
    speedMin: 60,
    speedMax: 140,
    /** Phaser 각도(도): 270 = 위쪽. 위쪽 120° 부채꼴 */
    angleMin: 210,
    angleMax: 330,
    lifespanMinMs: 120,
    lifespanMaxMs: 180,
    startAlpha: 0.9,
    /** 색(emitter)별 동시 생존 상한: 관통 탄막에서도 비용을 묶어 둔다 */
    maxAlive: 90,
    depth: 12,
  } as const;
  ```

### I02. 텍스처
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.Spark = 'fx-spark'`; modify
  - `app/src/scenes/BootScene.ts` :: `TEXTURES`; modify
#### Details
- ```ts
  {
    key: TextureKeys.Spark,
    width: 3,
    height: 3,
    draw: (g) => {
      g.fillStyle(0xffffff);
      g.fillRect(0, 0, 3, 3);
    },
  },
  ```

### I03. GameScene — 색 전달 · emitter · 호출 지점
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `ShotData`, `SPARK_COLORS`(신규 상수), 필드 `sparkEmitters`, `create`, `fireWeapon`, `firePetVolley`, `hitSpark`(신규), `onBulletHitEnemy`, `onBulletHitBoss`; modify
#### Details
- `ShotData`에 필드를 추가한다(풀 재사용 시 매 발사마다 새 객체로 덮어쓰므로 잔존 문제는 없다):
  ```ts
  /** hit-spark tint: the bullet's color */
  color: number;
  ```
- 파일 상단 상수(`BULLET_TEXTURES` 아래):
  ```ts
  /** one particle emitter per spark color (bolts, pet missiles, each crescent level) */
  const SPARK_COLORS: readonly number[] = [COLORS.playerBullet, COLORS.pet, ...Object.values(CRESCENT_STYLES).map((s) => s.color)];
  ```
- 필드: `private sparkEmitters!: Map<number, Phaser.GameObjects.Particles.ParticleEmitter>;`
- `create()`: `this.muzzleFlash` 생성(T02) 다음에 추가한다. 씬 인스턴스는 재시작 시 재사용되지만 표시 객체는 shutdown 때 파괴되므로, 매 create마다 새로 만든다.
  ```ts
  this.sparkEmitters = new Map();
  for (const color of SPARK_COLORS) {
    const emitter = this.add
      .particles(0, 0, TextureKeys.Spark, {
        speed: { min: HIT_SPARK.speedMin, max: HIT_SPARK.speedMax },
        angle: { min: HIT_SPARK.angleMin, max: HIT_SPARK.angleMax },
        lifespan: { min: HIT_SPARK.lifespanMinMs, max: HIT_SPARK.lifespanMaxMs },
        scale: { start: 1, end: 0 },
        alpha: { start: HIT_SPARK.startAlpha, end: 0 },
        tint: color,
        blendMode: Phaser.BlendModes.ADD,
        emitting: false,
        maxAliveParticles: HIT_SPARK.maxAlive,
      })
      .setDepth(HIT_SPARK.depth);
    this.sparkEmitters.set(color, emitter);
  }
  ```
- `fireWeapon()`: 루프 전에 색을 계산하고, ShotData 생성에 넣는다.
  ```ts
  const color = isCrescentLook(spec.look) ? CRESCENT_STYLES[spec.look].color : COLORS.playerBullet;
  // ...
  const data: ShotData = { damage: spec.damage, pierce: spec.pierce, hitIds: ..., hitBoss: false, color };
  ```
- `firePetVolley()`: `const shot: ShotData = { damage: PET.missileDamage, pierce: false, hitIds: null, hitBoss: false, color: COLORS.pet };`
- 신규 메서드:
  ```ts
  /** weak hit feedback; silently skipped for an unknown color */
  private hitSpark(x: number, y: number, color: number): void {
    this.sparkEmitters.get(color)?.explode(HIT_SPARK.count, x, y);
  }
  ```
- `onBulletHitEnemy`: 관통 중복 체크/`disableBody` 블록 **다음**, `if (onEnemyBulletHit(...))` **앞**에 `this.hitSpark(bullet.x, bullet.y, shot.color);`
  - 관통 탄이 이미 맞힌 적은 그 위에서 `return`하므로 스파크가 중복되지 않는다.
  - `disableBody`는 x/y를 바꾸지 않으므로 순서는 문제없다.
- `onBulletHitBoss`: `if (this.boss.isEntering(now)) return;` **다음** 줄에 `this.hitSpark(bullet.x, bullet.y, shot.color);`
  - 이 위치보다 위에 두면 무적 등장 중에도 불티가 튀어 "맞는 것처럼" 보인다.
- 궁극기(`useUltimate` → `killEnemy`)는 탄 피격이 아니므로 스파크가 없다(의도).
- import: `HIT_SPARK`를 `../logic/effects`에서, `CRESCENT_STYLES`·`isCrescentLook`을 `../config/crescent`에서 가져온다(T01/T02에서 이미 일부 import됨).

### I04. 테스트
- Related Files:
  - `app/test/logic/effects.test.ts`; modify
    - `HIT_SPARK.count === 3`
    - `180 < angleMin < angleMax < 360`(아래로 튀지 않음)
    - `lifespanMaxMs ≤ 200`(약하게)
    - `maxAlive ≥ count`
  - `app/e2e/effects.mjs`; modify — T02 체크 다음, `await t.finish()` 앞에 추가:
    ```js
    // hit sparks: record hitSpark calls, check color and that particles are alive right after the hit
    const watchSparks = () => t.game((s) => {
      const proto = Object.getPrototypeOf(s);
      s.__sparks = [];
      s.hitSpark = (x, y, c) => { s.__sparks.push(c); return proto.hitSpark.call(s, x, y, c); };
      return 1;
    });
    const sparkOnHit = async (lv, color) => {
      await isolate();
      await watchSparks();
      await t.page.evaluate(async (lv) => {
        const s = window.__SKY_GAME__.scene.getScene('Game');
        const mod = await import('/src/entities/enemies.ts');
        mod.spawnShip(s.world, 'normal', { x: 240, y: 450 });
        s.run.powerLevel = lv; s.run.nextFireAtMs = 0;
      }, lv);
      for (let i = 0; i < 25; i++) {
        const st = await t.game((s, color) => ({ n: s.__sparks.length, ok: s.__sparks.every((c) => c === color), alive: s.sparkEmitters.get(color).getAliveParticleCount() }), color);
        if (st.n >= 1 && st.alive > 0) return st;
        await t.sleep(40);
      }
      return t.game((s, color) => ({ n: s.__sparks.length, ok: s.__sparks.every((c) => c === color), alive: s.sparkEmitters.get(color).getAliveParticleCount() }), color);
    };
    const sBolt = await sparkOnHit(1, 0xfff176);
    t.check('bolt hit makes yellow sparks', sBolt.n >= 1 && sBolt.ok && sBolt.alive > 0 && sBolt.alive <= 90, sBolt);
    const sCres = await sparkOnHit(9, 0xff9800);
    await t.page.screenshot({ path: `${OUT}/effects-spark-lv9.png` });
    t.check('crescent hit makes orange sparks', sCres.n >= 1 && sCres.ok && sCres.alive > 0, sCres);
    await t.game((s) => { s.run.nextFireAtMs = 1e12; return 1; });
    await t.sleep(300);
    const faded = await t.game((s) => [...s.sparkEmitters.values()].reduce((a, e) => a + e.getAliveParticleCount(), 0));
    t.check('sparks fade within 0.3s', faded === 0, faded);
    ```
    - `isolate`와 `OUT`은 T01에서 이미 정의되어 있다.
    - 적은 y=450에서 아래로 내려오고 탄은 y≈680에서 위로 600px/s로 날아가므로, 0.5초 안에 맞는다.
  - `app/e2e/sniper.mjs`; modify — 파일 끝의 `for (const lv of [5, 9])` 면역 루프
    - `st0` evaluate 안에 카운터를 설치한다(`s.player.setPosition` 앞에):
      `const proto = Object.getPrototypeOf(s); s.__sparkCount = 0; s.hitSpark = (x, y, c) => { s.__sparkCount++; return proto.hitSpark.call(s, x, y, c); };`
    - `st1` 반환 객체에 `sparks: s.__sparkCount`를 추가한다.
    - 체크 조건에 `&& st1.sparks === 0`을 추가한다. 체크 이름은 `sniper ignores player bullets, no sparks (Lv${lv})`로 바꾼다.

### I05. 통합 검증
- 이 Task의 마지막으로 전체 스위트(12개)를 돌린다. 섬광과 스파크가 더해진 상태에서 다음 FPS 기준을 지켜야 한다.
  - `weapon-powerups`의 `Lv21 fps` 최소 ≥ 55
  - `combat`의 스트레스 체크: 평균 ≥ 55, 최소 ≥ 50
- FPS 기준에 미달하면 다음 순서로 줄이고 결정 문서 D07에 반영 사항을 적는다.
  1. `HIT_SPARK.maxAlive` 90 → 45
  2. `count` 3 → 2

## Acceptance Criteria
- [ ] 볼트, 초승달, 펫 유도탄이 적이나 보스에게 피해를 줄 때 탄 색의 불티 3개가 위쪽으로 튀고 0.3초 안에 모두 사라진다.
- [ ] 저격형에 맞은 탄(통과)과 등장 중인 보스에 맞은 탄에는 스파크가 없다. 관통 탄은 같은 대상에 스파크를 한 번만 낸다.
- [ ] `npm --prefix app run e2e` 12개 스위트 모두 PASS, FPS 기준 유지.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `npm --prefix app run e2e` — `all suites passed`
- 스크린샷 `app/e2e/out/effects-crescent-lv9.png`, `effects-crescent-lv16.png`, `effects-muzzle-lv13.png`, `effects-spark-lv9.png` 육안 확인

## Commit Message
```text
feat(fx): add faint hit sparks in the bullet's color

Plan: 2026-12-04-crescent-visual
Phase: P01-crescent-visual
Task: T03-hit-sparks

- three additive sparks per damaging hit, pooled per color, capped at 90 alive
- none on immune snipers or a boss that is still entering
- effects and sniper e2e cover colors, fade-out and the immune cases
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 88f2e6e
