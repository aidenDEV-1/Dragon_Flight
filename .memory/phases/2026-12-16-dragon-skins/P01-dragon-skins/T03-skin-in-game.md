# Task: T03 장착 스킨을 게임에 반영

## Status: pending

## Goal
`skyadventure.skins`의 장착 스킨이 jade면, 다음 판이 시작될 때 GameScene이 jade 그림 23장만 불러와 같은 텍스처 키로 바꾸고, 비행 애니메이션·공격·필살기·잎이 jade로 보이며, 불꽃·발사 섬광·기본 총알 불꽃·잎 불꽃·대시 잔상 색이 jade 색표를 쓴다. 장착이 보라면 지금과 똑같다. 그림 하나라도 못 불러오면 바꾸지 않고 이전 스킨으로 계속한다.

## Decision Summary
- [D01, D08, D09](../../../decisions/2026-12-16-dragon-skins.md). 부팅은 보라만, 게임 시작 때 장착 스킨만 불러온다. 텍스처 키는 그대로(`TextureKeys.Player` 등) 두고 내용만 바꾼다 → 무기·탄 판정 코드는 손대지 않는다.
- 안전한 교체: 새 그림을 임시 키(`${key}@${skin}`)로 먼저 받고, 23장이 모두 있으면 그때 옛 텍스처를 지우고 임시 키 이름을 바꾼다(`TextureManager.renameTexture`).

## Implementation

### I01. 스킨 텍스처 모듈 (`src/scenes/skinTextures.ts`, new)

- Related Files:
  - `app/src/scenes/skinTextures.ts` :: `SKIN_TEXTURE_FILES`, `LOADED_SKIN_KEY`, `skinAssetDir`, `loadSkinTextures`, `createDragonFlyAnim`, `queueSkinSwap`, `finishSkinSwap` — new
  - `app/src/config/keys.ts` :: `TextureKeys`, `AnimKeys` — read-only
  - `app/src/logic/skins.ts` :: `SkinId` — read-only (T02)

#### Details
```ts
import Phaser from 'phaser';
import { AnimKeys, TextureKeys } from '../config/keys';
import type { SkinId } from '../logic/skins';

/** texture key -> file name: the 23 images that change with the dragon skin (same names in every skin folder) */
export const SKIN_TEXTURE_FILES: ReadonlyArray<readonly [string, string]> = [
  [TextureKeys.Player, 'player-dragon-0.png'],
  [TextureKeys.PlayerF1, 'player-dragon-1.png'],
  [TextureKeys.PlayerF2, 'player-dragon-2.png'],
  [TextureKeys.PlayerF3, 'player-dragon-3.png'],
  [TextureKeys.UltFlame, 'ult-dragon-flame.png'],
  [TextureKeys.PlayerBullet, 'breath-early-1.png'],
  [TextureKeys.PlayerBolt5, 'breath-early-6.png'],
  [TextureKeys.PlayerBolt6, 'breath-early-7.png'],
  [TextureKeys.PlayerBolt7, 'breath-early-8.png'],
  [TextureKeys.Leaf, 'breath-leaf.png'],
  [TextureKeys.Crescent, 'breath-evo-3.png'],
  [TextureKeys.CrescentAmber, 'breath-evo-4.png'],
  [TextureKeys.CrescentOrange, 'breath-evo-5.png'],
  [TextureKeys.CrescentEmber, 'breath-evo-14.png'],
  [TextureKeys.CrescentBlaze, 'breath-evo-15.png'],
  [TextureKeys.CrescentInferno, 'breath-evo-16.png'],
  [TextureKeys.DragonBreath17, 'breath-dragon-17.png'],
  [TextureKeys.DragonBreath18, 'breath-dragon-18.png'],
  [TextureKeys.DragonBreath19, 'breath-dragon-19.png'],
  [TextureKeys.DragonBreath20, 'breath-dragon-20.png'],
  [TextureKeys.DragonBreath21, 'breath-dragon-21.png'],
  [TextureKeys.WingL, 'breath-wing-l.png'],
  [TextureKeys.WingR, 'breath-wing-r.png'],
];

/** game registry: which skin the textures above hold now (unset = violet from the boot) */
export const LOADED_SKIN_KEY = 'loadedSkin';

export function skinAssetDir(skin: SkinId): string {
  return skin === 'violet' ? 'assets/sprites/' : `assets/skins/${skin}/`;
}

/** BootScene: the violet set under the real keys */
export function loadSkinTextures(load: Phaser.Loader.LoaderPlugin, skin: SkinId): void {
  for (const [key, file] of SKIN_TEXTURE_FILES) load.image(key, `${skinAssetDir(skin)}${file}`);
}

/** (Re)builds the 4-frame flight animation: its frames point at the texture objects, so it must follow a swap. */
export function createDragonFlyAnim(anims: Phaser.Animations.AnimationManager): void {
  if (anims.exists(AnimKeys.DragonFly)) anims.remove(AnimKeys.DragonFly);
  anims.create({
    key: AnimKeys.DragonFly,
    frames: [TextureKeys.Player, TextureKeys.PlayerF1, TextureKeys.PlayerF2, TextureKeys.PlayerF3].map((key) => ({ key })),
    frameRate: 10,
    repeat: -1,
  });
}

const tmpKey = (key: string, skin: SkinId) => `${key}@${skin}`;

/** GameScene.preload: queue the equipped skin under temporary keys when it is not the one loaded. */
export function queueSkinSwap(scene: Phaser.Scene, skin: SkinId): void {
  const loaded = (scene.registry.get(LOADED_SKIN_KEY) as SkinId | undefined) ?? 'violet';
  if (loaded === skin) return;
  for (const [key, file] of SKIN_TEXTURE_FILES) {
    if (!scene.textures.exists(tmpKey(key, skin))) scene.load.image(tmpKey(key, skin), `${skinAssetDir(skin)}${file}`);
  }
}

/**
 * GameScene.create (first thing): when all 23 temporary textures arrived, they replace the real keys.
 * Otherwise (a file failed) the loaded skin stays and the leftovers are dropped. Returns the skin now loaded.
 */
export function finishSkinSwap(scene: Phaser.Scene, skin: SkinId): SkinId {
  const loaded = (scene.registry.get(LOADED_SKIN_KEY) as SkinId | undefined) ?? 'violet';
  if (loaded === skin) return loaded;
  const tmps = SKIN_TEXTURE_FILES.map(([key]) => tmpKey(key, skin));
  if (!tmps.every((t) => scene.textures.exists(t))) {
    for (const t of tmps) if (scene.textures.exists(t)) scene.textures.remove(t);
    console.warn(`skin ${skin}: some images failed to load, keeping ${loaded}`);
    return loaded;
  }
  SKIN_TEXTURE_FILES.forEach(([key], i) => {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    scene.textures.renameTexture(tmps[i], key);
  });
  createDragonFlyAnim(scene.anims);
  scene.registry.set(LOADED_SKIN_KEY, skin);
  return skin;
}
```
- 왜 create 첫 줄에서 바꾸나: preload의 load `complete` 리스너 순서에 기대지 않기 위해. Phaser는 preload에서 큐가 비어 있으면 바로 create를 부른다(같은 스킨이면 아무 일 없음).
- `textures.remove`가 안전한 이유: 이 23개 키는 GameScene만 쓴다(Title·Shop·HoF·GameOver·Pause는 안 씀; 계획 때 grep 확인). 이전 판의 게임 오브젝트는 scene shutdown 때 이미 파괴됐다.

### I02. BootScene

- Related Files:
  - `app/src/scenes/BootScene.ts` :: `preload`(403~425행의 플레이어·총알·날개·필살기 `this.load.image` 23줄), `create`(469~476행 DragonFly 애니메이션) — modify

#### Details
- preload: 23줄(Player, PlayerF1~F3, UltFlame, PlayerBullet, PlayerBolt5~7, Leaf, Crescent~CrescentInferno, DragonBreath17~21, WingL, WingR)을 지우고 그 자리에 `loadSkinTextures(this.load, 'violet'); // the equipped skin replaces these when a run starts (skinTextures.ts)`. UFO·얼굴·보스·화면 로드는 그대로.
- create: `if (!this.anims.exists(AnimKeys.DragonFly)) { this.anims.create({...}) }` 블록을 `if (!this.anims.exists(AnimKeys.DragonFly)) createDragonFlyAnim(this.anims);`로. `this.registry.set(LOADED_SKIN_KEY, 'violet');`를 그 앞에 추가.
- `AnimKeys` import가 더 안 쓰이면 정리(tsc noUnusedLocals 여부 확인).

### I03. GameScene

- Related Files:
  - `app/src/scenes/GameScene.ts` :: `SPARK_COLORS`(140행, 삭제), 필드, `preload`(new), `create`(시작부 + 383행 spark emitter 루프), `spawnDashGhost`(674행), `fireWeapon`(681·686·695행) — modify
  - `app/src/config/skins.ts` :: `SKIN_PALETTES`, `SkinPalette` — read-only (T02)
  - `app/src/logic/skins.ts` :: `loadSkins`, `SkinId` — read-only (T02)

#### Details
- import 추가: `import { finishSkinSwap, queueSkinSwap } from './skinTextures';`, `import { SKIN_PALETTES, type SkinPalette } from '../config/skins';`, `import { loadSkins, type SkinId } from '../logic/skins';`. `CRESCENT_STYLES` import는 쓰는 곳이 없어지면 `isCrescentLook`만 남긴다.
- 140행 `const SPARK_COLORS …` 삭제.
- 필드(다른 `!` 필드 옆): `/** the dragon skin of this run (e2e reads it) */ skin!: SkinId;` `private palette!: SkinPalette;`
- 새 메서드(생성자 아래):
  ```ts
  preload(): void {
    queueSkinSwap(this, loadSkins().equipped);
  }
  ```
- `create()` 첫 부분 `useHdCamera(this);` 바로 다음:
  ```ts
  // the equipped dragon skin: textures swapped under the same keys (or kept when a file failed), effect colors follow it
  this.skin = finishSkinSwap(this, loadSkins().equipped);
  this.palette = SKIN_PALETTES[this.skin];
  ```
- spark emitter 루프(383행): `for (const color of SPARK_COLORS)` → `for (const color of new Set([this.palette.playerBullet, this.palette.leaf, ...Object.values(this.palette.crescent)]))`. (Set: 스킨 안에서 같은 색이 겹쳐도 emitter 하나.)
- spawnDashGhost: `.setTint(COLORS.pet)` → `.setTint(this.palette.pet)`.
- fireWeapon:
  - `const color = isCrescentLook(spec.look) ? this.palette.crescent[spec.look] : this.palette.playerBullet;`
  - `this.muzzleFlash.setTint(this.palette.crescent[spec.look]);`
  - `const shotColor = shot.look === 'leaf' ? this.palette.leaf : color;`
- `COLORS` import는 다른 곳에서 계속 쓰이므로 유지.

#### 함정
- `finishSkinSwap`보다 먼저 `this.player`를 만들면 안 된다(옛 텍스처를 잡은 채 remove되어 깨진 그림). create 맨 앞에 둔다.
- 애니메이션을 다시 만들지 않으면 플레이어가 첫 프레임(새 스킨)과 나머지 프레임(지워진 옛 텍스처)을 섞어 보이거나 오류가 난다 → `createDragonFlyAnim`이 교체 뒤 반드시 실행.
- 스킨이 바뀌면 hit spark emitter 키(색)도 바뀐다: `hitSpark(x, y, shot.color)`는 같은 판 안에서 만든 색만 쓰므로 맞다. 다른 곳에서 CRESCENT_STYLES 색으로 `sparkEmitters.get`을 부르는 코드가 남으면 안 된다(grep 확인).
- `config/crescent.ts`의 `CRESCENT_STYLES`는 보라 값 출처로 남긴다(테스트·`isCrescentLook`이 씀).

### I04. e2e `app/e2e/skins.mjs` (new) + run-all

- Related Files:
  - `app/e2e/skins.mjs` — new
  - `app/e2e/run-all.mjs` :: `suites` — modify (`'skins'`를 `'shop'` 앞에)

#### Details
```js
// Dragon skins: the equipped skin replaces the 23 dragon textures when a run starts, effect colors follow it, a failed file keeps the old skin.
import { open, OUT } from './lib.mjs';
const t = await open();
const setSkins = (v) => t.page.evaluate((x) => localStorage.setItem('skyadventure.skins', JSON.stringify(x)), v);
const restart = async () => {
  await t.page.evaluate(() => window.__SKY_GAME__.scene.getScene('Game').scene.restart({})); // {}: a restart without data would reuse the last run's data
  await t.sleep(600); // the swap loads 23 small images
  await t.page.waitForFunction(() => window.__SKY_GAME__.scene.isActive('Game') && !!window.__SKY_GAME__.scene.getScene('Game').player);
  await t.game((s) => { s.run.health.invincibleUntilMs = 1e12; s.run.nextBonusAtMs = Infinity; return 1; });
};
const look = () => t.game((s) => {
  const src = (k) => s.textures.get(k).getSourceImage().src ?? '';
  const keys = ['player', 'player-f1', 'player-f2', 'player-f3', 'ult-dragon-flame', 'bullet-player', 'bullet-leaf', 'bullet-crescent', 'bullet-dragon-21', 'bullet-wing-r'];
  return {
    skin: s.skin,
    srcs: keys.map(src),
    animSrc: s.anims.get('dragon-fly').frames.map((f) => f.frame.source.image.src),
    temps: s.textures.getTextureKeys().filter((k) => k.includes('@')).length,
  };
});
await t.page.evaluate(() => localStorage.removeItem('skyadventure.skins'));
await t.start();
const v = await look();
t.check('default: violet from assets/sprites', v.skin === 'violet' && v.srcs.every((u) => u.includes('/assets/sprites/')), v);

await setSkins({ equipped: 'jade', pulls: { jade: 1 } });
await restart();
const j = await look();
t.check('equipped jade: all dragon textures and the flight animation come from skins/jade, no temp keys left',
  j.skin === 'jade' && j.srcs.every((u) => u.includes('/assets/skins/jade/')) && j.animSrc.every((u) => u.includes('/assets/skins/jade/')) && j.temps === 0, j);
// Lv21 fire: muzzle flash and the spark emitter use the jade palette (dragon21 0xd0feda)
await t.game((s) => { s.run.powerLevel = 21; s.run.nextFireAtMs = 0; return 1; });
await t.sleep(300);
const c = await t.game((s) => ({ tint: s.muzzleFlash.tintTopLeft, sparks: [...s.sparkEmitters.keys()] }));
t.check('jade palette: muzzle flash and sparks', c.tint === 0xd0feda && c.sparks.includes(0xd0feda) && !c.sparks.includes(0xf5d0fe), c);
await t.page.screenshot({ path: `${OUT}/skin-jade.png` });

// a skin that is not owned falls back to violet
await setSkins({ equipped: 'ice', pulls: { jade: 1 } });
await restart();
t.check('unowned equip reads as violet', (await look()).skin === 'violet', '');

// a missing file keeps the loaded skin (violet now), no temp keys left
await t.page.route('**/assets/skins/ember/breath-wing-r.png', (r) => r.abort());
await setSkins({ equipped: 'ember', pulls: { jade: 1, ember: 1 } });
await restart();
const e = await look();
t.check('a failed file keeps the old skin', e.skin === 'violet' && e.srcs.every((u) => u.includes('/assets/sprites/')) && e.temps === 0, e);
await t.page.unroute('**/assets/skins/ember/breath-wing-r.png');

// every skin loads and shows (screenshots for the result sheet), then back to violet
for (const id of ['ice', 'ember', 'pearl', 'obsidian', 'violet']) {
  await setSkins({ equipped: id, pulls: { jade: 1, ice: 1, ember: 1, pearl: 1, obsidian: 1 } });
  await restart();
  await t.game((s) => { s.run.powerLevel = 21; s.run.nextFireAtMs = 0; return 1; });
  await t.sleep(400);
  const l = await look();
  t.check(`skin ${id} loads`, l.skin === id && l.srcs.every((u) => u.includes(id === 'violet' ? '/assets/sprites/' : `/assets/skins/${id}/`)), l.skin);
  await t.page.screenshot({ path: `${OUT}/skin-${id}.png` });
}
await t.page.evaluate(() => localStorage.removeItem('skyadventure.skins'));
await t.finish();
```
- `t.finish()`의 'no page errors'가 실패 파일 케이스에서 깨지면(Phaser가 loaderror를 page error로 내지 않으므로 보통 통과), `console.warn`만 남는지 확인.
- `getSourceImage().src`는 절대 URL(`http://localhost:5180/assets/...`)이라 `includes`로 비교.

## Acceptance Criteria
- [ ] 장착 jade → 다음 판의 비행 4프레임·공격 그림·필살기·잎이 jade, 효과 색이 jade 색표.
- [ ] 장착 보라 또는 미보유 → 지금과 같은 보라(그림 URL이 `assets/sprites/`).
- [ ] 스킨 파일 하나가 실패하면 이전 스킨 유지, 임시 텍스처가 남지 않는다.
- [ ] 다른 e2e 전부 통과(보라 기본값이라 영향 없음).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; cd app && npx tsc --noEmit && npx vitest run` — 통과.
- dev 서버 재시작(BootScene 변경: TaskStop 후 `npm run dev` 재시작) 뒤 `node app/e2e/run-all.mjs` — all suites passed (skins 포함 16개).
- 결과 이미지: `app/e2e/out/skin-{violet,jade,ice,ember,pearl,obsidian}.png`에서 플레이어·총알이 보이는 아래쪽(y 300~768)을 잘라 3×2로 붙인 `design-assets/skins-t03.png`, 각 칸에 스킨 이름. `open`으로 띄운다.

## Commit Message
```text
feat(skins): the equipped dragon skin is loaded when a run starts

Plan: 2026-12-16-dragon-skins
Phase: P01-dragon-skins
Task: T03-skin-in-game

- GameScene loads only the equipped skin's 23 images under temporary keys
  and swaps them in when all arrived (a failed file keeps the old skin)
- The flight animation is rebuilt after a swap
- Sparks, muzzle flash, leaf and dash afterimage use the skin's palette
```

## Progress
- [ ] 구현 완료
- [ ] 검증 통과
- commit: pending
