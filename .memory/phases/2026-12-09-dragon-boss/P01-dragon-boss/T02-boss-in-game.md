# Task: T02 보스가 드래곤 그림 사용(크기·입·판정·대체)

## Status: pending

## Goal
`app/src/assets/boss/boss-dragon.png`(T01, git 제외)가 있으면 포격함은 가로 240px, 요새는 200px 드래곤으로 나온다. 포격함 탄과 요새 눈 레이저는 사람 얼굴의 입에서 나가고, 몸통 판정은 그림에 맞는다. 포격함은 좌우로 순찰할 때 날개가 화면 밖으로 나가지 않는다. 파일이 없으면(GitHub Pages 공개본, 다른 PC) 지금의 도형 보스와 똑같이 동작한다.

## Decision Summary
- 결정 [D02](../../../decisions/2026-12-09-dragon-boss.md)(둘 다, A 240 / B 200), [D03](../../../decisions/2026-12-09-dragon-boss.md)(없으면 도형), [D04](../../../decisions/2026-12-09-dragon-boss.md)(입·판정·순찰). 선행: T01(텍스처 480×448, 입 (240, 364)).
- 그림 하나를 두 보스가 같이 쓴다. 텍스처 키는 새로 `boss-dragon` 하나. 기존 `boss-a`/`boss-b` 도형 텍스처는 대체용으로 그대로 둔다.
- 파일 존재 여부는 **빌드 시점** `import.meta.glob`으로 판단한다(없으면 로드 요청 자체가 없음 → 404·콘솔 오류 없음). 게임 안에서는 `textures.exists('boss-dragon')`로 분기한다.
- 요새 드론 자리(`DRONE.slots`)·소환 위치(포격함 y+39, 요새 방어형 y+52)는 그대로.

## Implementation

### I01. 순수 모듈 `bossArt.ts`

- Related Files:
  - `app/src/logic/bossArt.ts` :: `BOSS_ART`, `bossArtScale`, `bossMouthOffsetY`, `FALLBACK_MOUTH_Y` — new
  - `app/test/logic/bossArt.test.ts` — new

#### Details
```ts
// Dragon boss art (app/src/assets/boss/boss-dragon.png, made by prepare-sprites.py). Pure: must not import phaser.
import type { BossKind } from './boss';

export const BOSS_ART = {
  /** texture px (2x); prepare-sprites.py BOSS_TEX */
  textureWidth: 480,
  textureHeight: 448,
  /** the photo's mouth, texture px from the top (x is the centre) */
  mouthY: 364,
  /** on-screen width per boss: gunship 240, fortress 200 (height follows the ratio) */
  displayWidth: { A: 240, B: 200 } as Record<BossKind, number>,
  /** Arcade body in texture px: the box around the hit shape (T07: chest triangle + head circle), the broad phase for overlaps */
  body: { x: 105, y: 105, w: 270, h: 300 },
} as const;

/** shot / beam origin below the sprite centre for the old drawn bosses (gunship muzzle, fortress eye) */
export const FALLBACK_MOUTH_Y: Record<BossKind, number> = { A: 31, B: 0 };

/** sprite scale for the dragon texture */
export function bossArtScale(kind: BossKind): number {
  return BOSS_ART.displayWidth[kind] / BOSS_ART.textureWidth;
}

/** world px from the sprite centre down to the mouth (dragon art) */
export function bossMouthOffsetY(kind: BossKind): number {
  return (BOSS_ART.mouthY - BOSS_ART.textureHeight / 2) * bossArtScale(kind);
}
```
- 확인한 값: A 배율 0.5 → 화면 240×224, 입 +70. B 배율 0.41667 → 200×186.7, 입 +58.33.
- Test cases (`bossArt.test.ts`):
  1. `bossArtScale('A') === 0.5`, `bossArtScale('B')` ≈ 0.41667(`toBeCloseTo(0.41667, 4)`).
  2. `bossMouthOffsetY('A') === 70`, `bossMouthOffsetY('B')` ≈ 58.33(`toBeCloseTo(58.333, 2)`).
  3. 몸통 상자가 텍스처 안: `body.x >= 0`, `body.x + body.w <= textureWidth`, `body.y >= 0`, `body.y + body.h <= textureHeight`, 가로 가운데 정렬(`body.x * 2 + body.w === textureWidth`).
  4. 입이 몸통 상자 안(턱까지 판정): `body.y < mouthY && mouthY < body.y + body.h`.
  5. `FALLBACK_MOUTH_Y` = `{ A: 31, B: 0 }`(예전 `BOSS_A.muzzleY`와 요새 눈 = 중심).

### I02. 텍스처 키와 불러오기

- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.BossDragon` — `BossDragon: 'boss-dragon',`를 `BossB: 'boss-b',` 다음 줄에 추가; modify
  - `app/src/scenes/BootScene.ts` :: `BOSS_DRAGON_URL`, `preload` — modify

#### Details
- BootScene 모듈 상단(`FACE_URLS` 정의 아래):
  ```ts
  /** Dragon boss art (src/assets/boss, gitignored: has the user's photo). Missing = the drawn boss textures. */
  const BOSS_DRAGON_URL: string | undefined = Object.values(
    import.meta.glob('../assets/boss/boss-dragon.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>,
  )[0];
  ```
- `preload` 끝(`FACE_URLS.forEach(...)` 다음 줄):
  ```ts
  if (BOSS_DRAGON_URL) this.load.image(TextureKeys.BossDragon, BOSS_DRAGON_URL);
  ```
- `TEXTURES`의 `BossA`·`BossB` 도형 항목은 **지우지 않는다**(대체용).

### I03. Boss가 그림을 고르고 크기·판정·입 위치를 정함

- Related Files:
  - `app/src/entities/boss.ts` :: `Boss.dragon`, `Boss.mouthOffsetY`, `constructor` — modify

#### Details
- import 추가: `import { BOSS_ART, bossArtScale, bossMouthOffsetY, FALLBACK_MOUTH_Y } from '../logic/bossArt';`
- 필드 추가(클래스 필드 목록, `alive = true;` 위):
  ```ts
  /** true when the dragon art is loaded (app/src/assets/boss/boss-dragon.png); false = the old drawn boss */
  readonly dragon: boolean;
  /** world px from the sprite centre to where shots / the eye laser start (the dragon's mouth) */
  readonly mouthOffsetY: number;
  ```
- 생성자의 스프라이트 부분(현재 42~45행)을 교체:
  ```ts
  this.dragon = world.scene.textures.exists(TextureKeys.BossDragon);
  const key = this.dragon ? TextureKeys.BossDragon : kind === 'A' ? TextureKeys.BossA : TextureKeys.BossB;
  this.sprite = world.scene.physics.add.sprite(GAME_WIDTH / 2, BOSS.startY, key);
  this.sprite.setDepth(9).setScale(this.dragon ? bossArtScale(kind) : ENEMY_SPRITE_SCALE);
  const body = this.sprite.body as Phaser.Physics.Arcade.Body;
  body.setImmovable(true);
  if (this.dragon) {
    const b = BOSS_ART.body; // texture px (Arcade scales it with the sprite)
    body.setSize(b.w, b.h, false);
    body.setOffset(b.x, b.y);
  } else {
    this.sprite.setBodySize(this.sprite.width * 0.8, this.sprite.height * 0.7, true);
  }
  this.mouthOffsetY = this.dragon ? bossMouthOffsetY(kind) : FALLBACK_MOUTH_Y[kind];
  ```
  (그다음 줄 `this.sprite.setVelocity(0, ...)`는 그대로.)
  - 주의: `readonly` 필드는 생성자에서 한 번만 대입한다. `this.health` 등 기존 대입 순서는 건드리지 않는다.

### I04. 포격함: 입에서 발사, 순찰 끝을 폭에 맞춤

- Related Files:
  - `app/src/entities/bossA.ts` :: `BOSS_A`, `updateBossA` — modify

#### Details
- `BOSS_A`에서 `muzzleY: 31,` 줄과 `patrolMaxX: GAME_WIDTH - 80,` 줄을 삭제. `patrolMinX: 80,` 위에 주석 `// patrol edge: max(patrolMinX, half the boss's on-screen width) from each side`.
- `updateBossA`:
  ```ts
  const muzzle = { x: s.x, y: s.y + boss.mouthOffsetY };
  ```
  ```ts
  // patrol left/right; the edge keeps the wings on screen
  const edge = Math.max(BOSS_A.patrolMinX, s.displayWidth / 2);
  const speed = phase === 'FINAL' ? BOSS_A.finalPatrolSpeed : BOSS_A.patrolSpeed;
  if (s.x <= edge) boss.patrolDir = 1;
  else if (s.x >= GAME_WIDTH - edge) boss.patrolDir = -1;
  s.setVelocity(boss.patrolDir * speed, 0);
  ```
  - 도형 보스는 `displayWidth`가 156이라 edge = 80(지금과 같음). 드래곤은 120.
  - `GAME_WIDTH` import는 이미 있다.

### I05. 요새: 눈 레이저를 입에서

- Related Files:
  - `app/src/entities/bossB.ts` :: `updateBossB`의 `beamTo` — modify

#### Details
- 현재 65행:
  ```ts
  const beamTo = (t: number): Segment => ({ x1: s.x, y1: s.y, x2: eyeSweepX(fromLeft, t), y2: GAME_HEIGHT });
  ```
  →
  ```ts
  const beamTo = (t: number): Segment => ({ x1: s.x, y1: s.y + boss.mouthOffsetY, x2: eyeSweepX(fromLeft, t), y2: GAME_HEIGHT });
  ```
  바로 위 주석 "a thick beam from the eye sweeps across"는 "from the eye (the dragon's mouth) sweeps across"로.
- 같은 함수의 시작선·끝선 예고(telegraph)가 `beamTo`를 쓰면 자동으로 따라온다. 직접 `s.y`를 쓰는 예고 코드가 있으면 같은 `+ boss.mouthOffsetY`를 붙인다(`grep -n "s.y" app/src/entities/bossB.ts`로 확인; 소환 `s.y + 52`는 그대로).

### I06. e2e·README

- Related Files:
  - `app/e2e/boss-gunship.mjs` — modify
  - `app/e2e/boss-fortress.mjs` — modify
  - `README.md`(루트) — modify

#### Details
- `boss-gunship.mjs`: 8행 `t.check('boss appears at 75s ...')` 다음에 추가:
  ```js
  // dragon art when app/src/assets/boss/boss-dragon.png exists (gitignored), otherwise the drawn gunship
  const art = await t.game((s) => ({ key: s.boss.sprite.texture.key, w: Math.round(s.boss.sprite.displayWidth), h: Math.round(s.boss.sprite.displayHeight), mouth: s.boss.mouthOffsetY, bodyW: Math.round(s.boss.sprite.body.width) }));
  t.check('gunship art: 240px dragon firing from the mouth (or the drawn gunship without the file)',
    (art.key === 'boss-dragon' && art.w === 240 && art.h === 224 && art.mouth === 70 && art.bodyW === 135)
    || (art.key === 'boss-a' && art.w === 156 && art.mouth === 31), art);
  ```
  (body.width = 270 × 0.5 = 135.)
- `boss-fortress.mjs`:
  - 9행 `t.check('cycle 2 boss is the fortress ...')` 다음에 추가:
    ```js
    const artB = await t.game((s) => ({ key: s.boss.sprite.texture.key, w: Math.round(s.boss.sprite.displayWidth), mouth: Math.round(s.boss.mouthOffsetY) }));
    t.check('fortress art: 200px dragon (or the drawn fortress without the file)',
      (artB.key === 'boss-dragon' && artB.w === 200 && artB.mouth === 58) || (artB.key === 'boss-b' && artB.w === 182 && artB.mouth === 0), artB);
    ```
  - 눈 레이저 체크(현재 70행 `sweep`와 76행): `sweep`이 돌려주는 객체에 `mouth: s.boss.mouthOffsetY`를 추가하고, 76행 조건 `sw1.y1 === sw1.bossY`를 `Math.abs(sw1.y1 - (sw1.bossY + sw1.mouth)) <= 1`로 바꾼다(`y1`·`bossY`는 이미 반올림됨).
- README 보스 문단(`- **보스 2종**` 줄) 첫 문장 괄호 뒤에 추가: "보스는 드래곤 그림(포격함 가로 240px, 요새 200px)이고 탄·눈 레이저는 입에서 나갑니다. 그림 파일(`app/src/assets/boss/boss-dragon.png`)은 본인 사진이 들어 있어 git에 없고, 없으면 예전 도형 보스로 나옵니다."

## Acceptance Criteria
- [ ] 파일이 있으면 포격함 240×224, 요새 200×187로 드래곤이 보이고, 포격함 탄과 요새 눈 레이저가 얼굴의 입에서 나간다.
- [ ] 포격함이 순찰 끝에서도 날개가 화면 밖으로 나가지 않는다(x 120~600).
- [ ] 몸통 상자(105,105)–(375,405)가 가슴부터 턱까지 덮는다(정확한 피격 모양은 T07의 삼각형+원).
- [ ] 파일을 치우고 dev 서버를 재시작하면 도형 보스·예전 크기·예전 발사 위치로 돌아가고 콘솔·페이지 오류가 없다.
- [ ] 요새 드론·소환·기둥 레이저 등 다른 패턴은 그대로 동작한다.

## Validation
- `cd app && npx vitest run test/logic/bossArt.test.ts` — 통과
- `cd app && npm test && npm run build` — 통과(파일이 있을 때와 없을 때 둘 다 빌드 가능해야 함; CI(GitHub Actions)는 파일 없이 빌드한다)
- `cd app && node e2e/run-all.mjs` — 전부 통과(파일 있는 상태). 특히 boss-gunship·boss-fortress·boss-cycle·finale.
- 대체 확인: `mv app/src/assets/boss/boss-dragon.png "$SCRATCH/"`(세션 스크래치패드) → dev 서버 재시작 → `node app/e2e/run-all.mjs boss-gunship boss-fortress` 통과(도형 분기 체크) → 파일 되돌리고 dev 서버 재시작.
- 육안: `app/e2e/out/boss-gunship-p1.png`, `boss-gunship-final.png`, `boss-fortress-drones.png`, `boss-fortress-eye.png`를 `open`으로 띄워 크기·입 위치·드론 자리를 사용자에게 보여 준다.

## Commit Message
```text
feat(boss): both bosses use the dragon art, firing from its mouth

Plan: 2026-12-09-dragon-boss
Phase: P01-dragon-boss
Task: T02-boss-in-game

- boss-dragon.png (gitignored) is picked up at build time; gunship 240px, fortress 200px
- Shots and the eye laser start at the mouth, the body box fits the torso, the gunship
  patrol keeps the wings on screen
- Without the file the drawn bosses keep their old size, body and origins
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
