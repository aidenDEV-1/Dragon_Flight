# Task: T03 고른 진화 단계를 게임 안 비행 모습에 반영

## Status: pending

## Goal
`skyadventure.skins`에 jade 2단계가 장착되어 있으면 다음 판 시작 때 비행 4프레임(`player`, `player-f1..f3`)은 `assets/skins/jade/stage-2/`에서, 나머지 19장(공격·필살기·잎)은 `assets/skins/jade/`에서 불러와 바꾼다. 1단계면 지금과 똑같다. 같은 스킨이라도 단계가 바뀌면 다시 불러온다.

## Decision Summary
- [D05, D09](../../../decisions/2026-12-18-dragon-shop.md). 교체 단위를 "스킨"에서 "모습(look) = 스킨 + 단계"로 넓힌다. registry 값은 `'jade:2'` 같은 문자열이다.
- 효과 색(`SKIN_PALETTES`)은 스킨만 따른다(단계 무관).

## Implementation

### I01. `app/src/scenes/skinTextures.ts`

- Related Files:
  - `app/src/scenes/skinTextures.ts` :: `SKIN_TEXTURE_FILES`(그대로), `FLIGHT_KEYS`(new), `LOADED_SKIN_KEY`, `lookId`(new), `parseLookId`(new), `skinAssetDir`, `skinFileUrl`(new), `loadSkinTextures`, `createDragonFlyAnim`(그대로), `queueSkinSwap`, `finishSkinSwap` — modify
  - `app/src/logic/skins.ts` :: `SkinLook`, `SkinId`, `DragonStage`, `SKIN_IDS` — read-only (T02)

#### Details
- import: `import { SKIN_IDS, type DragonStage, type SkinId, type SkinLook } from '../logic/skins';`
- `SKIN_TEXTURE_FILES` 배열은 그대로 둔다.
- 추가·교체(파일의 `LOADED_SKIN_KEY`부터 끝까지):
  ```ts
  /** the 4 flight frames: they follow the chosen stage (assets/skins/<skin>/stage-<n>/), the rest follows the skin only */
  export const FLIGHT_KEYS: readonly string[] = [TextureKeys.Player, TextureKeys.PlayerF1, TextureKeys.PlayerF2, TextureKeys.PlayerF3];

  /** game registry: which look the textures above hold now, as lookId() (unset = 'violet:1' from the boot) */
  export const LOADED_SKIN_KEY = 'loadedSkin';
  export const lookId = (look: SkinLook): string => `${look.skin}:${look.stage}`;
  export function parseLookId(id: unknown): SkinLook {
    const [skin, stage] = typeof id === 'string' ? id.split(':') : [];
    const n = Number(stage);
    return (SKIN_IDS as readonly string[]).includes(skin) && (n === 1 || n === 2 || n === 3)
      ? { skin: skin as SkinId, stage: n as DragonStage }
      : { skin: 'violet', stage: 1 };
  }

  export function skinAssetDir(skin: SkinId): string {
    return skin === 'violet' ? 'assets/sprites/' : `assets/skins/${skin}/`;
  }

  export function skinFileUrl(look: SkinLook, key: string, file: string): string {
    if (look.stage > 1 && FLIGHT_KEYS.includes(key)) return `assets/skins/${look.skin}/stage-${look.stage}/${file}`;
    return `${skinAssetDir(look.skin)}${file}`;
  }

  /** BootScene: a look under the real keys (violet stage I) */
  export function loadSkinTextures(load: Phaser.Loader.LoaderPlugin, look: SkinLook): void {
    for (const [key, file] of SKIN_TEXTURE_FILES) load.image(key, skinFileUrl(look, key, file));
  }

  // createDragonFlyAnim: unchanged

  const tmpKey = (key: string, look: SkinLook) => `${key}@${lookId(look)}`;
  const loadedLook = (scene: Phaser.Scene) => parseLookId(scene.registry.get(LOADED_SKIN_KEY));

  /** GameScene.preload: queue the equipped look under temporary keys when it is not the one loaded. */
  export function queueSkinSwap(scene: Phaser.Scene, look: SkinLook): void {
    if (lookId(loadedLook(scene)) === lookId(look)) return;
    for (const [key, file] of SKIN_TEXTURE_FILES) {
      if (!scene.textures.exists(tmpKey(key, look))) scene.load.image(tmpKey(key, look), skinFileUrl(look, key, file));
    }
  }

  /**
   * GameScene.create (first thing): when all 23 temporary textures arrived, they replace the real keys.
   * Otherwise (a file failed) the loaded look stays and the leftovers are dropped. Returns the look now loaded.
   */
  export function finishSkinSwap(scene: Phaser.Scene, look: SkinLook): SkinLook {
    const loaded = loadedLook(scene);
    if (lookId(loaded) === lookId(look)) return loaded;
    const tmps = SKIN_TEXTURE_FILES.map(([key]) => tmpKey(key, look));
    if (!tmps.every((t) => scene.textures.exists(t))) {
      for (const t of tmps) if (scene.textures.exists(t)) scene.textures.remove(t);
      console.warn(`skin ${lookId(look)}: some images failed to load, keeping ${lookId(loaded)}`);
      return loaded;
    }
    SKIN_TEXTURE_FILES.forEach(([key], i) => {
      if (scene.textures.exists(key)) scene.textures.remove(key);
      scene.textures.renameTexture(tmps[i], key);
    });
    createDragonFlyAnim(scene.anims);
    scene.registry.set(LOADED_SKIN_KEY, lookId(look));
    return look;
  }
  ```

#### 함정
- 임시 키에 `:`가 들어간다(`player@jade:2`). Phaser 텍스처 키는 아무 문자열이나 된다. e2e는 `@`로 임시 키를 센다(그대로 동작).
- 같은 스킨의 다른 단계로 바꿀 때도 23장 전부 다시 받는다. 단순함을 위해서다(19장은 캐시에서 온다).

### I02. BootScene

- Related Files: `app/src/scenes/BootScene.ts` :: `preload`, `create` — modify
- `loadSkinTextures(this.load, 'violet')` → `loadSkinTextures(this.load, { skin: 'violet', stage: 1 })`.
- `this.registry.set(LOADED_SKIN_KEY, 'violet');` → `this.registry.set(LOADED_SKIN_KEY, lookId({ skin: 'violet', stage: 1 }));`, import에 `lookId` 추가.

### I03. GameScene

- Related Files: `app/src/scenes/GameScene.ts` :: import, `skin` 필드, `preload`, `create` 시작부 — modify
- import: `import { equippedLook, loadSkins, type DragonStage, type SkinId } from '../logic/skins';`
- 필드: `skin!: SkinId;` 아래에 `/** the chosen stage of this run's dragon (e2e reads it) */ stage!: DragonStage;`
- `preload()`: `queueSkinSwap(this, equippedLook(loadSkins()));`
- `create()`:
  ```ts
  const look = finishSkinSwap(this, equippedLook(loadSkins()));
  this.skin = look.skin;
  this.stage = look.stage;
  this.palette = SKIN_PALETTES[this.skin];
  ```
  (지금의 `this.skin = finishSkinSwap(this, loadSkins().equipped);` 줄과 주석 위치 그대로.)

### I04. e2e `app/e2e/skins.mjs`

- Related Files: `app/e2e/skins.mjs` :: `look`, 검사 추가 — modify

#### Details
- `look(id)` → `look(id, stage = 1)`. 브라우저 안에서 파일 경로를 키마다 정한다:
  ```js
  const FLIGHT = ['player', 'player-f1', 'player-f2', 'player-f3'];
  const dirFor = (key) => (stage > 1 && FLIGHT.includes(key) ? `/assets/skins/${id}/stage-${stage}/` : id === 'violet' ? '/assets/sprites/' : `/assets/skins/${id}/`);
  ```
  `fetch(dir + file)`를 `fetch(dirFor(key) + file)`로. 반환값에 `stage: s.stage` 추가. `evaluate` 인자에 `stage` 추가.
- 기존 검사는 그대로(1단계).
- 마지막 반복문(모든 스킨) 앞에 새 검사:
  ```js
  // stage II / III: the flight frames come from skins/<skin>/stage-<n>/, the shots stay the skin's
  await setSkins({ equipped: 'jade', pulls: { jade: 8 }, stage: { jade: 2 } });
  await restart();
  const j2 = await look('jade', 2);
  t.check('jade stage II: flight frames from skins/jade/stage-2, shots from skins/jade', j2.skin === 'jade' && j2.stage === 2 && j2.all && j2.anim && j2.temps === 0, j2);
  await t.page.screenshot({ path: `${OUT}/skin-jade-2.png` });
  await setSkins({ equipped: 'violet', pulls: { violet: 7 }, stage: { violet: 3 } });
  await restart();
  const v3 = await look('violet', 3);
  t.check('violet stage III (1 free + 7 pulled): flight frames from skins/violet/stage-3', v3.skin === 'violet' && v3.stage === 3 && v3.all && v3.anim, v3);
  await t.page.screenshot({ path: `${OUT}/skin-violet-3.png` });
  // a stage the copies do not open reads as the highest open one
  await setSkins({ equipped: 'ice', pulls: { ice: 3 }, stage: { ice: 3 } });
  await restart();
  const i2 = await look('ice', 2);
  t.check('ice stage III with 3 copies plays stage II', i2.skin === 'ice' && i2.stage === 2 && i2.all, i2);
  ```
- 그다음 반복문(`['ice','ember','pearl','obsidian','violet']`)은 저장 `stage`를 주지 않으므로 1단계다. 그대로 둔다.

## Acceptance Criteria
- [ ] 2·3단계 장착 → 비행 4프레임이 단계 그림, 공격 그림은 스킨 그림.
- [ ] 1단계와 기본 보라는 지금과 같다.
- [ ] 열리지 않은 단계 저장값은 열린 최고 단계로 동작한다.
- [ ] 다른 e2e 전부 통과.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run` — 통과.
- dev 서버 재시작(BootScene 변경) 뒤 `node app/e2e/run-all.mjs skins` → 통과, 그다음 `node app/e2e/run-all.mjs` 전체.
  - 무작위 의존 체크(ultimate "time charges ~1%/s", dash cooldown, enemies "100s has defender")가 가끔 실패하는 것은 기존 문제다. 실패하면 그 suite만 단독으로 다시 돌려 통과를 확인한다.
- 결과 이미지: `app/e2e/out/skin-jade.png`, `skin-jade-2.png`, `skin-violet.png`, `skin-violet-3.png`에서 플레이어 주변(world x 260~460, y 560~720, 캔버스는 ×2)을 잘라 2×2(각 칸에 이름)로 붙인 `design-assets/stage-t03.png`. `open`.

## Commit Message
```text
feat(skins): the chosen evolution stage flies in the game

Plan: 2026-12-18-dragon-shop
Phase: P01-dragon-shop
Task: T03-stage-in-game

- The texture swap works on a look (skin + stage): stage II and III take
  the flight frames from skins/<skin>/stage-<n>/, the shots stay the skin's
- e2e checks jade stage II, violet stage III and a stage that is not open
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
