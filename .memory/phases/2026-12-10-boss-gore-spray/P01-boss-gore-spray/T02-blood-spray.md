# Task: T02 피 뿜기 연출 (분수 그림 제거)

## Status: done

## Goal
보스가 총알에 맞으면 맞은 자리와 얼굴 두 곳에서, 날아가는 방향으로 늘어진 줄무늬 피가 아래·양옆(반원)으로 빠르게 뿜어진다. 위로 솟는 Codex 분수 그림과 위로 튀었다 떨어지는 둥근 방울은 없어진다. HP 75/50/25% 단계와 사망 때는 얼굴(사망: 몸 가운데)에서 사방으로 크게 터진다. 사용자 평가 "분수처럼 위로 튕겨서 너무 귀여움"을 고친다.

## Decision Summary
- [D02~D04](../../../decisions/2026-12-10-boss-gore-spray.md). 시안 `design-assets/boss-gore-concept.png`의 C 스타일(각도 -10°~190°, Phaser 각도: 0 = 오른쪽, 90 = 아래)을 맞은 자리 + 얼굴 둘 다에 쓴다.
- 피 양은 HP와 무관하게 항상 많다(피해 정도는 얼굴 피 자국 오버레이가 보여 준다). 분수 그림 4장(`blood-fountain-1..4.png`)은 로드·파일·생성 스크립트 모두 제거.
- 턱에서 떨어지는 방울(HP 25% 이하)은 둥근 `blood-drop`으로 남긴다(아래로 떨어지는 것이라 "튀김" 문제가 아님).

## Implementation

### I01. 순수 상수·함수 (`bossGore.ts`)

- Related Files:
  - `app/src/logic/bossGore.ts` :: `BLOOD` (교체), `SPRAY` (new), `DRIP` (new), `FOUNTAIN` (삭제), `hitFountain` (삭제), `sprayAngle` (new) — modify
  - `app/src/logic/bossGore.ts` :: `FACE`, `faceDamageStage`, `faceBlend`, `DRAGON_PIECES`, `gridPieces`, `SHATTER`, `pieceLaunch` — read-only. 단 `SHATTER.bloodCenter`·`bloodPerPiece`는 아래에서 값 변경.

#### Details
- 1행 주석: "Boss gore (adults only, requested): blood sprays from the hit and the face, face blood that builds up with damage, death pieces."
- `BLOOD`와 `FOUNTAIN`, `hitFountain`을 지우고 아래로 바꾼다:
  ```ts
  /**
   * Blood spray (2026-12-10-boss-gore-spray): streaks fly out fast to the sides and down (Phaser degrees: 0 = right,
   * 90 = down), from the bullet hit and from the face on every hit. The amount does not depend on hp: the face shows the damage.
   */
  export const SPRAY = {
    angleMin: -10,
    angleMax: 190,
    /** streaks at the bullet hit */
    hitDrops: 16,
    /** streaks from the face per spurt */
    faceDrops: 16,
    /** the face spurts at most this often (rapid fire: a steady gush, not one spurt per bullet) */
    faceEveryMs: 70,
    speedMin: 260,
    speedMax: 620,
    gravityY: 380,
    lifespanMinMs: 280,
    lifespanMaxMs: 560,
    /** world scale of the blood-streak texture (12x5 world px at 1) at birth and death */
    scaleStart: 1,
    scaleEnd: 0.4,
    maxAlive: 420,
    /** stage up (75/50/25%) and death: all round (0..360) */
    burstSpeedMax: 760,
    stageDrops: 70,
    burstMaxAlive: 260,
    depth: 10, // above the boss (9); the player (10 too) is created earlier, sparks are 12
  } as const;

  /** under 25% hp: one round drop falls from the chin this often (dragon only) */
  export const DRIP = {
    everyMs: 120,
    angleMin: 85,
    angleMax: 95,
    speedMin: 20,
    speedMax: 60,
    gravityY: 600,
    lifespanMinMs: 600,
    lifespanMaxMs: 900,
  } as const;

  /** a particle's rotation (degrees) for its velocity: the streak texture points along +x */
  export function sprayAngle(vx: number, vy: number): number {
    return (Math.atan2(vy, vx) * 180) / Math.PI;
  }
  ```
- `SHATTER.bloodCenter: 60` → `120`, `bloodPerPiece: 10` → `14` (사방 폭발 emitter로 터짐).

### I02. 텍스처·키·로드

- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.BloodFountain1..4` (삭제), `FOUNTAIN_KEYS` (삭제), `TextureKeys.BloodStreak` (new) — modify
  - `app/src/scenes/BootScene.ts` :: `TEXTURES` (blood-streak 추가), import·preload의 `FOUNTAIN_KEYS` 줄(418행) — modify
  - `app/public/assets/sprites/blood-fountain-1.png` … `-4.png` — delete (`git rm`)
  - `app/scripts/prepare-sprites.py` :: `FOUNTAIN_SRC`, `FOUNTAIN_TEX`, `blood_fountains`, `main()`의 `blood_fountains()` 호출 — delete

#### Details
- keys.ts: `BloodDrop: 'blood-drop'` 옆에 `BloodStreak: 'blood-streak',`. `BloodFountain1..4` 4줄과 80행 `FOUNTAIN_KEYS` 삭제.
- BootScene `TEXTURES`의 BloodDrop 항목 바로 뒤:
  ```ts
  {
    // boss blood spray: a streak pointing along +x (particles rotate it to their velocity)
    key: TextureKeys.BloodStreak,
    density: RENDER_SCALE,
    width: 12,
    height: 5,
    draw: (g) => {
      g.fillStyle(0x8a000c);
      g.fillEllipse(6, 2.5, 12, 4.4);
      g.fillStyle(0xb3001a, 0.95);
      g.fillCircle(9.2, 2.5, 2.2); // heavier head, thin tail behind it
      g.fillStyle(0xe53935, 0.6);
      g.fillCircle(9.6, 1.9, 0.8);
    },
  },
  ```
- BootScene import에서 `FOUNTAIN_KEYS` 제거, 418행 삭제.
- prepare-sprites.py: `FOUNTAIN_SRC`/`FOUNTAIN_TEX` 상수(주석 포함 3줄), `def blood_fountains()` 함수, `main()`의 `blood_fountains()` 호출 삭제. 다른 출력은 그대로여야 한다.

### I03. GameScene 연출

- Related Files:
  - `app/src/scenes/GameScene.ts` :: 필드(207~213행), `create()`의 피 emitter(399~414행), `update`의 턱 방울(589~593행), `onBulletHitBoss`(836~838행), `onBossDamaged`(866~870행), `shatterBoss`(883~885, 899행), `spawnFountain`(905~938행) — modify
  - `app/src/entities/boss.ts` :: `facePoint(texY)` — read-only (드래곤: 텍스처 y를 월드로, 도형 보스: 스프라이트 중심)

#### Details
- import 9행: `import { DRAGON_PIECES, DRIP, FACE, gridPieces, pieceLaunch, SHATTER, SPRAY, sprayAngle } from '../logic/bossGore';` 5행에서 `FOUNTAIN_KEYS` 제거.
- 필드: `blood`, `bloodBurst` 유지 + `private bloodDrip!: Phaser.GameObjects.Particles.ParticleEmitter;`, `private nextFaceSprayAtMs = 0;` 추가. `hitFountains`, `fountainFlip` 필드와 주석 삭제.
- create() 피 emitter 교체:
  ```ts
  // boss blood (normal blend: ADD would turn the red neon). Streaks turn to their flight direction.
  const k = 1 / RENDER_SCALE;
  const sprayConfig = (angle: { min: number; max: number }, speedMax: number, maxAlive: number): Phaser.Types.GameObjects.Particles.ParticleEmitterConfig => ({
    speed: { min: SPRAY.speedMin, max: speedMax },
    angle,
    gravityY: SPRAY.gravityY,
    lifespan: { min: SPRAY.lifespanMinMs, max: SPRAY.lifespanMaxMs },
    scale: { start: SPRAY.scaleStart * k, end: SPRAY.scaleEnd * k },
    alpha: { start: 1, end: 0.2 },
    rotate: {
      onEmit: (p) => sprayAngle(p!.velocityX, p!.velocityY),
      onUpdate: (p) => sprayAngle(p.velocityX, p.velocityY),
    },
    emitting: false,
    maxAliveParticles: maxAlive,
  });
  this.blood = this.add.particles(0, 0, TextureKeys.BloodStreak, sprayConfig({ min: SPRAY.angleMin, max: SPRAY.angleMax }, SPRAY.speedMax, SPRAY.maxAlive)).setDepth(SPRAY.depth);
  this.bloodBurst = this.add.particles(0, 0, TextureKeys.BloodStreak, sprayConfig({ min: 0, max: 360 }, SPRAY.burstSpeedMax, SPRAY.burstMaxAlive)).setDepth(SPRAY.depth);
  this.bloodDrip = this.add
    .particles(0, 0, TextureKeys.BloodDrop, {
      speed: { min: DRIP.speedMin, max: DRIP.speedMax },
      angle: { min: DRIP.angleMin, max: DRIP.angleMax },
      gravityY: DRIP.gravityY,
      lifespan: { min: DRIP.lifespanMinMs, max: DRIP.lifespanMaxMs },
      scale: { start: ENEMY_SPRITE_SCALE * 1.2, end: ENEMY_SPRITE_SCALE * 0.6 },
      alpha: { start: 1, end: 0.25 },
      emitting: false,
      maxAliveParticles: 40,
    })
    .setDepth(SPRAY.depth);
  this.nextFaceSprayAtMs = 0;
  this.nextBloodDripAtMs = 0;
  ```
  `RENDER_SCALE` import가 GameScene에 없으면 `'../logic/artScale'`에서 추가. Phaser 3.90 `EmitterOpCustomUpdateConfig`의 `onEmit(particle?, key, value)`, `onUpdate(particle, key, t, value)` 시그니처 — 타입 오류가 나면 매개변수 타입을 `Phaser.GameObjects.Particles.Particle`로 명시. `hitFountains = []`, `fountainFlip = false` 줄 삭제.
- update 턱 방울: `BLOOD.dripEveryMs` → `DRIP.everyMs`, `this.blood.emitParticleAt` → `this.bloodDrip.emitParticleAt`.
- onBulletHitBoss: 836~838행(`this.blood.explode(BLOOD.perHit, …)`, `hitFountain`, `spawnFountain`)을 다음으로:
  ```ts
  this.blood.explode(SPRAY.hitDrops, bullet.x, bullet.y);
  if (now >= this.nextFaceSprayAtMs) {
    this.nextFaceSprayAtMs = now + SPRAY.faceEveryMs;
    const face = this.boss.facePoint(FACE.cy);
    this.blood.explode(SPRAY.faceDrops, face.x, face.y);
  }
  ```
  (`now`는 함수 위에서 이미 `this.run.elapsedMs`; `isEntering` return 뒤에 둔다 — 등장 중엔 피 없음 그대로.)
- onBossDamaged 단계 상승: `spawnFountain(...)` 줄 삭제, `this.bloodBurst.explode(SPRAY.stageDrops, p.x, p.y)`. 위치 `p`는 `facePoint(FACE.chinY)` → `facePoint(FACE.cy)`(얼굴에서 터짐). 주석 "stage up (75/50/25%): a round burst from the face". 흔들림 그대로.
- shatterBoss: `spawnFountain(3, …)` 줄과 위 주석 삭제. `bloodBurst.explode(SHATTER.bloodCenter, s.x, s.y)`·조각마다 `bloodPerPiece` 그대로(값은 I01에서 늘림).
- `spawnFountain` 메서드 전체 삭제.

#### 함정
- `BossDragonDead` 텍스처(죽은 얼굴 구운 것)와 조각 자르기는 건드리지 않는다.
- `this.blood` 이름을 유지하는 이유: e2e가 `s.blood`, `s.bloodBurst`의 `getAliveParticleCount()`를 읽는다.
- 얼굴 분사를 총알마다 하면 Lv21 연사(초당 수십 발)에서 입자가 폭주한다: `faceEveryMs` 제한과 `maxAliveParticles`가 FPS 방어선. `boss-gunship` e2e의 FINAL fps ≥ 55 체크가 이를 잡는다.
- 도형 보스(그림 파일 없는 공개본)는 `facePoint`가 스프라이트 중심을 돌려준다 → 얼굴 분사가 몸 가운데서 나온다. 의도된 동작.

### I04. 테스트

- Related Files:
  - `app/test/logic/bossGore.test.ts` :: `describe('hitFountain')` — 교체
  - `app/e2e/boss-gunship.mjs` :: gore 체크(45~65행), 사망 체크(98~109행) — modify

#### Details
- bossGore.test.ts: import에서 `BLOOD`, `hitFountain` 제거, `SPRAY`, `DRIP`, `sprayAngle` 추가. `describe('hitFountain')` 블록을 `describe('blood spray')`로:
  - 'sprays to the sides and down, never straight up': `SPRAY.angleMin <= 0 && SPRAY.angleMax >= 180` 그리고 270(위)이 범위 밖: `!(SPRAY.angleMin <= 270 && 270 <= SPRAY.angleMax)` 및 `!(SPRAY.angleMin <= -90 && -90 <= SPRAY.angleMax)`.
  - 'rotates streaks along their flight': `sprayAngle(1, 0)` → 0, `sprayAngle(0, 1)` → 90, `sprayAngle(-1, 0)` → 180, `sprayAngle(0, -1)` → -90 (toBeCloseTo).
  - 'drips fall straight down': `DRIP.angleMin < 90 && 90 < DRIP.angleMax`.
- boss-gunship.mjs gore 블록(45~67행, 스크린샷 포함)을 아래로 교체:
  ```js
  // gore: face stage rises with damage, a round burst from the face, face blood builds up (dragon); no fountain images
  await t.game((s) => { s.damageBoss(s.boss.health.maxHp * 0.3, s.run.elapsedMs, true); return 1; });
  await t.sleep(80); // overlays are set on POST_UPDATE
  const gore = await t.game((s) => {
    const L = s.boss.faceLayers;
    return {
      stage: s.boss.faceStage,
      layers: L.length,
      alphas: L.map((o) => Math.round(o.alpha * 100) / 100),
      burst: s.bloodBurst.getAliveParticleCount(),
      fountains: s.children.list.filter((o) => o.texture && String(o.texture.key).startsWith('blood-fountain')).length,
    };
  });
  t.check(
    'boss gore: stage up, round burst from the face, no fountain images, face blood builds (dragon)',
    gore.stage >= 1 && gore.burst > 0 && gore.fountains === 0 && (gore.layers === 0 || (gore.layers === 4 && gore.alphas[gore.stage - 1] > 0)),
    gore,
  );
  // hit spray: stand under the boss and fire; streaks from the hit and the face, flying sideways/down
  await t.game((s) => { s.player.setPosition(s.boss.sprite.x, 650); s.run.nextFireAtMs = 0; s.nextFaceSprayAtMs = 0; return 1; });
  await t.sleep(250);
  const spray = await t.game((s) => {
    const face = s.boss.facePoint(358); // FACE.cy
    const alive = s.blood.alive;
    return {
      tex: s.blood.texture.key,
      alive: alive.length,
      nearFace: alive.filter((p) => Math.hypot(p.x - face.x, p.y - face.y) < 120).length,
      up: alive.filter((p) => p.velocityY < -40).length,
    };
  });
  await t.page.screenshot({ path: `${OUT}/boss-gore.png` });
  t.check('hit spray: streaks at the hit and from the face, sideways/down (not a fountain)',
    spray.tex === 'blood-streak' && spray.alive >= 16 && spray.nearFace >= 4 && spray.up <= spray.alive * 0.15, spray);
  ```
  - `up` 비율 15% 이하인 이유: 각도 -10°~0°, 180°~190°만 살짝 위로 가고, 중력 380이 금방 아래로 꺾는다.
  - 기존 줄 `await t.sleep(120); await t.page.screenshot({ path: `${OUT}/boss-gore.png` });`(66~67행)은 위 블록에 포함되므로 삭제. 그 다음 `await t.sleep(6500);`부터는 그대로.
- 사망 체크(98~109행): `breakFx` 줄을 `const breakFx = await t.game((s) => s.bloodBurst.getAliveParticleCount());`로, 109행 조건 `breakFx === 1` → `breakFx >= 60`, 문구 'boss death: limbs fly apart (6 dragon / 4 drawn) with a round blood burst, clear within 1.4s'.

## Acceptance Criteria
- [ ] 총알이 보스에 맞으면 맞은 자리와 얼굴에서 줄무늬 피가 아래·양옆으로 뿜어진다. 위로 솟는 분수 그림이 없다.
- [ ] HP 75/50/25%에서 얼굴에서 사방으로, 사망 때 몸 가운데·조각마다 사방으로 터진다.
- [ ] 25% 이하에서 턱 방울은 둥글게 아래로 떨어진다.
- [ ] `blood-fountain-*` 텍스처·파일·스크립트 함수가 저장소에 남지 않는다(`git grep blood-fountain` → .memory 말고 0건, 단 e2e의 "fountains === 0" 확인 문자열은 예외).
- [ ] FINAL 패턴 중 FPS ≥ 55 유지.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run` — 통과.
- `npm run build` — 성공, `dist/assets/sprites/`에 blood-fountain 없음.
- `python3 -I app/scripts/prepare-sprites.py` 후 `git status --short app/public` — 분수 4장 삭제 외 변화 없음.
- dev 서버 재시작(BootScene 텍스처 변경: TaskStop 후 재시작) 뒤 `node app/e2e/run-all.mjs` — all suites passed.
- 결과 이미지: 보스를 띄우고 연사하며 80ms·220ms 간격으로 찍은 스크린샷 2장 + 단계 상승 순간 1장을 `design-assets/boss-gore-t02.png`로 나란히 붙여 `open`. 시안 `boss-gore-concept.png`의 C와 비교해 아래·양옆으로 뿜는지 눈으로 확인.

## Commit Message
```text
feat(boss): blood sprays from the hit and the face instead of fountains

Plan: 2026-12-10-boss-gore-spray
Phase: P01-boss-gore-spray
Task: T02-blood-spray

- Every hit throws streaks to the sides and down from the bullet and from
  the face (face spurts capped to one per 70ms)
- Stage-ups burst round from the face, death bursts from the body
- The Codex fountain images, their loader and their script step are removed;
  the chin drip keeps the round drops
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending

## 실행 중 바뀐 점
- 입자 회전 콜백은 `turn(p)` 도우미 하나로 묶었다(`onEmit`의 particle이 `undefined`일 수 있어 0도 반환).
- 결과: e2e 'hit spray' alive 126, 얼굴 근처 61, 위로 가는 입자 0. 사망 폭발 204개. FINAL FPS 60~61. 결과 이미지 `design-assets/boss-gore-t02.png`.
