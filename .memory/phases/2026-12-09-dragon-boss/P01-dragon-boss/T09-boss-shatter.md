# Task: T09 보스 처치 시 사지 박살(코인 유지)

## Status: done

## Goal
보스가 죽는 순간 그림이 6조각(왼·오른 날개, 왼·오른 발톱, 몸통, 머리)으로 쪼개져 바깥으로 튕겨 나가며 회전·낙하하다 1.1초 안에 사라진다. 동시에 Codex 처치 분수(`blood-fountain-4`, hp-00-break: 큰 피분수 + 갑옷·발톱 파편 그림)가 보스 자리에서 크게 터지고 피 방울도 터진다. 드래곤 조각은 얼굴 피가 가장 짙은 모습(죽는 순간 화면과 같은 그림)으로 쪼개진다. 코인 떨어뜨리기, 점수, 화면 번쩍임·흔들림, 다음 보스 일정, 피날레(골드 축제)는 지금 그대로다.

## Decision Summary
- 결정 [D11](../../../decisions/2026-12-09-dragon-boss.md), [D12](../../../decisions/2026-12-09-dragon-boss.md). 선행: T02(`Boss.dragon`, `bossArtScale`), T08(`bloodBurst` 이미터, `spawnFountain`, `FOUNTAIN`, `bossGore.ts`, 부팅 때 만든 `boss-dragon-dead` 텍스처 = 드래곤 + 얼굴 피 3·4. 오버레이 파일이 없으면 이 텍스처도 없다).
- 드래곤이고 `boss-dragon-dead`가 있으면 쪼개기 직전에 스프라이트 텍스처를 그것으로 바꾼다. 크기가 같아(480×448) 조각 좌표가 그대로다. 얼굴 피는 원래 따로 떠 있는 오버레이라, 이렇게 하지 않으면 조각에 피가 안 보인다.
- 조각은 그 텍스처에 **프레임**(잘라 보기 영역)을 추가해 만든다. 새 이미지를 만들지 않는다.
  - Phaser `Texture.add(name, sourceIndex, x, y, w, h)`
  - 이미 있는 프레임 이름이면 다시 만들지 않는다(`texture.has(name)`).
- 조각은 `this.physics.add.image`로 만든다. 속도·회전·중력은 Arcade가 처리한다. 어떤 collider에도 넣지 않으므로 아무것과도 부딪히지 않는다.
- 도형 보스(파일 없음)는 텍스처를 2×2로 나눈 4조각.

## Implementation

### I01. 조각 정의와 발사 규칙(순수)

- Related Files:
  - `app/src/logic/bossGore.ts` :: `SHATTER`, `DRAGON_PIECES`, `gridPieces`, `pieceLaunch`, `BossPiece` — modify(T08 파일)
  - `app/test/logic/bossGore.test.ts` — modify

#### Details
```ts
export interface BossPiece {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** dragon texture (480x448) cut into limbs: wings at the top corners, claws at the bottom corners, torso, head */
export const DRAGON_PIECES: BossPiece[] = [
  { name: 'wingL', x: 0, y: 0, w: 170, h: 250 },
  { name: 'wingR', x: 310, y: 0, w: 170, h: 250 },
  { name: 'torso', x: 170, y: 0, w: 140, h: 240 },
  { name: 'clawL', x: 0, y: 250, w: 165, h: 198 },
  { name: 'clawR', x: 315, y: 250, w: 165, h: 198 },
  { name: 'head', x: 165, y: 240, w: 150, h: 208 },
];

/** drawn boss: 2x2 grid of its texture */
export function gridPieces(w: number, h: number): BossPiece[] {
  const hw = Math.floor(w / 2);
  const hh = Math.floor(h / 2);
  return [
    { name: 'q0', x: 0, y: 0, w: hw, h: hh },
    { name: 'q1', x: hw, y: 0, w: w - hw, h: hh },
    { name: 'q2', x: 0, y: hh, w: hw, h: h - hh },
    { name: 'q3', x: hw, y: hh, w: w - hw, h: h - hh },
  ];
}

export const SHATTER = {
  speedMin: 180,
  speedMax: 320,
  /** extra upward kick so pieces arc before falling */
  liftY: 160,
  gravityY: 700,
  spinMinDeg: 180,
  spinMaxDeg: 540,
  lifeMs: 1100,
  fadeFromMs: 500,
  bloodCenter: 60,
  bloodPerPiece: 10,
  depth: 9,
} as const;

/**
 * Launch for a piece whose centre is (dx, dy) texture px from the texture centre: away from the centre
 * (straight up when it is the centre), plus a lift. rand() in [0, 1) is called 3 times (speed, spin sign, spin size).
 */
export function pieceLaunch(dx: number, dy: number, rand: () => number): { vx: number; vy: number; spinDeg: number } {
  const len = Math.hypot(dx, dy);
  const ux = len > 0 ? dx / len : 0;
  const uy = len > 0 ? dy / len : -1;
  const speed = SHATTER.speedMin + rand() * (SHATTER.speedMax - SHATTER.speedMin);
  const sign = rand() < 0.5 ? -1 : 1;
  const spinDeg = sign * (SHATTER.spinMinDeg + rand() * (SHATTER.spinMaxDeg - SHATTER.spinMinDeg));
  return { vx: ux * speed, vy: uy * speed - SHATTER.liftY, spinDeg };
}
```
- 테스트:
  1. `DRAGON_PIECES`가 텍스처 480×448 안에 있고 6개, 이름이 모두 다름.
  2. 조각들의 넓이 합 ≥ 480×448(빈틈 없이 덮음, 약간의 겹침 허용).
  3. `gridPieces(240, 128)` → 4개, 넓이 합 = 240×128. `gridPieces(281, 161)`처럼 홀수 크기도 합이 같음.
  4. `pieceLaunch(-10, 0, () => 0)` → vx = −180, vy = −160, spinDeg = −180. `pieceLaunch(0, 0, () => 0.99)` → vx 0, vy < −160(위로), spinDeg > 0.

### I02. 처치 연출

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `onBossDefeated`, `shatterBoss`(new) — modify
  - `app/src/logic/artScale.ts` :: `ENEMY_SPRITE_SCALE` — read-only

#### Details
- 새 메서드:
  ```ts
  /** Boss death: the sprite breaks into flying, spinning pieces with a burst of blood (coins and score are handled by the caller). */
  private shatterBoss(boss: Boss): void {
    const s = boss.sprite;
    // the face blood lives in separate overlays: cut the pieces from the baked dead face instead
    if (boss.dragon && this.textures.exists(TextureKeys.BossDragonDead)) s.setTexture(TextureKeys.BossDragonDead);
    const tex = s.texture;
    const src = tex.getSourceImage() as { width: number; height: number };
    const pieces = boss.dragon ? DRAGON_PIECES : gridPieces(src.width, src.height);
    const k = s.scaleX; // same on both axes
    this.bloodBurst.explode(SHATTER.bloodCenter, s.x, s.y);
    // Codex death fountain (hp-00-break) from the lower body, spraying up over the boss
    this.spawnFountain(3, s.x, s.y + s.displayHeight * 0.3, FOUNTAIN.breakWidth, false);
    for (const p of pieces) {
      const frame = `shatter-${p.name}`;
      if (!tex.has(frame)) tex.add(frame, 0, p.x, p.y, p.w, p.h);
      const dx = p.x + p.w / 2 - src.width / 2;
      const dy = p.y + p.h / 2 - src.height / 2;
      const img = this.physics.add.image(s.x + dx * k, s.y + dy * k, tex.key, frame).setScale(k).setDepth(SHATTER.depth);
      img.setData('bossPiece', true);
      const l = pieceLaunch(dx, dy, Math.random);
      const body = img.body as Phaser.Physics.Arcade.Body;
      body.setVelocity(l.vx, l.vy);
      body.setGravityY(SHATTER.gravityY);
      body.setAngularVelocity(l.spinDeg);
      body.setAllowGravity(true);
      this.bloodBurst.explode(SHATTER.bloodPerPiece, img.x, img.y);
      this.tweens.add({ targets: img, alpha: 0, delay: SHATTER.fadeFromMs, duration: SHATTER.lifeMs - SHATTER.fadeFromMs, onComplete: () => img.destroy() });
    }
  }
  ```
  - 조각은 `this.time`이 아니라 tween으로 사라진다. 일시정지(Pause 장면)가 이 장면의 tween을 멈추므로 멈춘 동안 조각도 멈춘다.
  - 보스는 회전하지 않으므로 조각 위치 = 중심 + 오프셋 × 배율이면 그림과 정확히 겹친 채 시작한다.
- `onBossDefeated`에서 `this.boss.destroy();` **바로 앞**에 `this.shatterBoss(this.boss);`.
  - `dropCoins(...)` 호출은 지금 자리(위쪽)에 그대로 둔다. 코인이 조각과 함께 터져 나온다.
  - `this.cameras.main.flash/shake`도 그대로.
- import: `DRAGON_PIECES, gridPieces, pieceLaunch, SHATTER`(`../logic/bossGore`; `FOUNTAIN`은 T08에서 이미 import), `TextureKeys`·`type Boss`는 이미 있음.
- `setTexture` 뒤 `this.boss.destroy()`가 바로 이어지므로 스프라이트가 바뀐 텍스처로 한 프레임 보일 일은 없다(같은 프레임 안).
- 피날레(3번째 보스)에서도 똑같이 박살 난 뒤 축제가 시작된다. `startFestival`이 화면 물체를 지우는 방식이면(적 그룹만 정리) 조각은 영향받지 않는다. `startFestival` 코드를 읽어 `this.children`을 통째로 지우지 않는지 확인한다.

### I03. e2e

- Related Files:
  - `app/e2e/boss-gunship.mjs` — modify(보스 처치 체크 근처, 기존 처치 후 코인 체크 앞)

#### Details
```js
// shatter: the boss breaks into pieces with the coins (6 for the dragon, 4 for the drawn boss), gone after ~1.1s
const pieces0 = await t.game((s) => s.children.list.filter((o) => o.getData && o.getData('bossPiece')).length);
const breakFx = await t.game((s) => s.children.list.filter((o) => o.texture && o.texture.key === 'blood-fountain-4').length);
await t.sleep(1400);
const pieces1 = await t.game((s) => s.children.list.filter((o) => o.getData && o.getData('bossPiece')).length);
t.check('boss death: limbs fly apart (6 dragon / 4 drawn) with the break fountain, clear within 1.4s', (pieces0 === 6 || pieces0 === 4) && breakFx === 1 && pieces1 === 0, { pieces0, breakFx, pieces1 });
```
- 이 체크는 기존 스위트가 보스를 죽이는 호출(`s.onBossDamaged(s.boss.hit(99999, ...))` 또는 플레이어 사격으로 처치) **바로 다음**에 넣는다. 죽인 직후 코인을 세는 기존 체크가 있다면 그 체크를 먼저 하고, 이 체크를 그 뒤에 둔다(1.4초 기다리는 동안 코인이 화면 밖으로 떨어질 수 있음).
- 스크린샷: 처치 직후 `t.sleep(250)` 뒤 `${OUT}/boss-shatter.png`.

## 구현 때 바뀐 점
- e2e: `pieces0`·`breakFx`는 기존 `defeat` 체크 바로 뒤에 세고, 1.4초 기다림과 `pieces1` 체크는 `after the first boss dies ...` 체크 **뒤**에 둔다. 그 체크가 "처치 후 2초 안"을 보기 때문에 앞에서 1.4초를 기다리면 깨질 수 있다.
- `boss-shatter.png`는 처치 순간 화면 번쩍임(400ms) 때문에 하얗게 찍힌다. 육안 확인은 `design-assets/boss-shatter-t09.png`(처치 뒤 200/450/750ms)로 했다.

## Acceptance Criteria
- [ ] 보스가 죽으면 날개·발톱·몸통·머리 6조각이 바깥으로 튕기며 돌고 떨어지다 1.1초 안에 사라지고, Codex 처치 분수(hp-00-break)와 피 방울이 함께 터진다.
- [ ] 드래곤 조각의 얼굴에는 죽는 순간처럼 피 자국이 짙게 보인다(오버레이 파일이 있을 때).
- [ ] 코인은 지금과 같은 개수·위치로 떨어지고 점수·"BOSS DEFEATED" 표시·다음 보스 일정이 그대로다.
- [ ] 조각은 기체·탄·코인과 부딪히지 않는다.
- [ ] 마지막 보스 처치 뒤 골드 축제가 정상으로 열린다(finale 스위트).
- [ ] 도형 보스는 4조각으로 같은 연출.

## Validation
- `cd app && npx vitest run test/logic/bossGore.test.ts` — 통과
- `cd app && npm test && npm run build` — 통과
- `cd app && node e2e/run-all.mjs` — 전부 통과(boss-gunship·boss-fortress·boss-cycle·finale·coins)
- 육안: `app/e2e/out/boss-shatter.png`, `boss-gore.png`(T08)를 `open`으로 띄워 사용자에게 보여 준다.

## Commit Message
```text
feat(boss): the boss shatters into flying limbs on death

Plan: 2026-12-09-dragon-boss
Phase: P01-dragon-boss
Task: T09-boss-shatter

- On death the boss texture is cut into wings, claws, torso and head frames that fly
  out spinning under gravity and fade within 1.1s, with the Codex break fountain
  and a blood burst; dragon pieces come from the baked bloodied face
- Coins, score, flash and the boss schedule are unchanged; the drawn boss breaks 2x2
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 84c020d
