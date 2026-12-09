# Task: T03 얼굴 사진 굽기·적마다 무작위 사진

## Status: done

## Goal
`app/src/assets/faces/`에 사진(png/jpg/jpeg/webp)을 넣고 빌드하면, 적이 나올 때마다 그중 한 장이 무작위로 UFO 얼굴 창(원형)에 들어간다. 사진이 한 장도 없으면 T02 스프라이트의 외계인 얼굴이 그대로 나온다. 사진 파일은 git에 올라가지 않는다. 사용자가 나중에 회사 Entra ID 프로필 사진을 넣을 자리를 만든다.

## Decision Summary
- 결정 [D02](../../../decisions/2026-12-09-ufo-enemies.md), [D06](../../../decisions/2026-12-09-ufo-enemies.md). 선행: T01(텍스처 키·`UFO_FACE`), T02(BootScene의 `UFO_TEXTURES`·`createUfoTexture(textures, key, kind, shieldOpacity, face?)`, `app/src/art/ufoCanvas.ts`의 `FaceDrawer = (ctx, win) => void`, 종류별 `UFO_FACE`).
- 사진은 **부팅 때 UFO 텍스처에 구워 넣는다**(적 1마리 = 스프라이트 1개 유지). 사진 i(1부터)마다 얼굴 있는 텍스처 8장(일반·돌진·방어 4단계·저격·드론)을 만든다. 키는 `${baseKey}@${i}`. 얼굴 0(외계인)은 기존 키 그대로라 사진이 없으면 e2e·텍스처 키가 지금과 똑같다.
- 사진 목록은 빌드 시점 `import.meta.glob`으로 모은다(폴더에 넣고 다시 빌드/dev 서버 재시작). Entra ID 연동(사진 내려받기)은 범위 밖 — 사용자가 파일을 넣는다.

## Implementation

### I01. 순수 모듈 `faces.ts`

- Related Files:
  - `app/src/logic/faces.ts` :: `faceTextureKey`, `pickFaceIndex`, `coverCrop` — new
  - `app/test/logic/faces.test.ts` — new

#### Details
```ts
// Pure: must not import phaser.

/** Texture key for a base enemy texture with face `face` (0 = the drawn alien, keeps the base key). */
export function faceTextureKey(baseKey: string, face: number): string {
  return face <= 0 ? baseKey : `${baseKey}@${face}`;
}

/** Face for a new enemy: 0 (alien) when there are no photos, otherwise a photo 1..count; r in [0, 1). */
export function pickFaceIndex(r: number, count: number): number {
  if (count <= 0) return 0;
  return 1 + Math.min(count - 1, Math.floor(r * count));
}

/** game registry key: how many photo faces were baked (0 = alien only) */
export const FACE_COUNT_KEY = 'faceCount';

/** Centered square crop of a w x h image (object-fit: cover into a circle). */
export function coverCrop(w: number, h: number): { sx: number; sy: number; size: number } {
  const size = Math.min(w, h);
  return { sx: (w - size) / 2, sy: (h - size) / 2, size };
}
```
- Test cases:
  1. `faceTextureKey('enemy', 0) === 'enemy'`, `faceTextureKey('enemy-defender-s1', 3) === 'enemy-defender-s1@3'`.
  2. `pickFaceIndex(0.5, 0) === 0`; `pickFaceIndex(0, 4) === 1`; `pickFaceIndex(0.999, 4) === 4`; `pickFaceIndex(1, 4) === 4`(경계 보호).
  3. `coverCrop(400, 300)` → `{ sx: 50, sy: 0, size: 300 }`; `coverCrop(96, 96)` → `{ sx: 0, sy: 0, size: 96 }`.

### I02. 사진 폴더와 git 제외

- Related Files:
  - `app/src/assets/faces/README.md` — new(커밋함)
  - `.gitignore`(저장소 루트) — modify

#### Details
- `.gitignore` 끝에 추가:
  ```
  # employee profile photos (Entra ID): never commit
  app/src/assets/faces/*
  !app/src/assets/faces/README.md
  ```
- `README.md` 내용(한국어): 이 폴더에 프로필 사진(png/jpg/jpeg/webp)을 넣으면 적 UFO 얼굴 창에 무작위로 들어간다 / 정사각형이 아니면 가운데를 정사각형으로 잘라 원으로 씀 / 권장 크기 128×128 이상 / 넣은 뒤 dev 서버 재시작 또는 다시 빌드 / **이 폴더의 사진은 git에 올라가지 않음(.gitignore)** / 배포 빌드하는 PC에 사진이 있어야 배포본에도 들어감 / 사진 1장당 텍스처 8장을 만들므로 100장 이하 권장.

### I03. BootScene: 사진 불러오기와 굽기

- Related Files:
  - `app/src/scenes/BootScene.ts` :: `FACE_URLS`, `bakeFaceTexture`, `bakeFaces`, `preload`, `create` — modify
  - `app/src/art/ufoCanvas.ts` :: `composeUfo`, `FaceDrawer` — read-only (T02; `face`를 주면 얼굴 창으로 잘라 그린 뒤 유리 반사를 위에 그린다)

#### Details
- 모듈 상단:
  ```ts
  import { coverCrop, FACE_COUNT_KEY, faceTextureKey } from '../logic/faces';

  /** Photos dropped into src/assets/faces (gitignored), collected at build time; sorted for a stable order. */
  const FACE_URLS: string[] = Object.entries(
    import.meta.glob('../assets/faces/*.{png,jpg,jpeg,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>,
  ).sort(([a], [b]) => a.localeCompare(b)).map(([, url]) => url);

  // photo versions are made for every entry of T02's UFO_TEXTURES ([texture key, kind, shield bubble alpha])
  ```
- **굽기 함수**(export: e2e가 호출):
  ```ts
  /**
   * Composes the `kind` UFO again into `outKey` (UFO_TEXTURES key + `@n`) with `faceKey` (any loaded texture) in the
   * face window instead of the alien: centered square crop covering the window square. createUfoTexture clips it to
   * the window (UFO_FACE[kind]) and draws the glass on top; defender stages keep their shield layer under the face.
   */
  export function bakeFaceTexture(textures: Phaser.Textures.TextureManager, kind: ShipKind, shieldOpacity: number, faceKey: string, outKey: string): void {
    const photo = textures.get(faceKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const c = coverCrop(photo.width, photo.height);
    createUfoTexture(textures, outKey, kind, shieldOpacity, (ctx, win) => {
      ctx.drawImage(photo, c.sx, c.sy, c.size, c.size, win.cx - win.r, win.cy - win.r, win.r * 2, win.r * 2);
    });
  }

  /** Bakes every base texture for each face key (face i+1 = faceKeys[i]) and stores the count in the registry. */
  export function bakeFaces(scene: Phaser.Scene, faceKeys: string[]): void {
    faceKeys.forEach((faceKey, i) => {
      for (const [baseKey, kind, op] of UFO_TEXTURES) bakeFaceTexture(scene.textures, kind, op, faceKey, faceTextureKey(baseKey, i + 1));
    });
    scene.registry.set(FACE_COUNT_KEY, faceKeys.length);
  }
  ```
  - 사진 버전은 원본 텍스처를 복사하지 않고 같은 스프라이트로 다시 합성한다. 얼굴 창 위치는 종류마다 다르다(`UFO_FACE`: 방어형 (51,45) r24, 드론 (50,44) r26, 나머지 (50,42) r26). 방어형은 사진이 방어막 층 위에 그려져 사진에는 거품 색이 덮이지 않는다 — 허용(육안 확인).
- **preload 끝에 추가**: `FACE_URLS.forEach((url, i) => this.load.image(`face-photo-${i + 1}`, url));`
- **create**: T02의 `UFO_TEXTURES` 루프(`createUfoTexture`) 뒤, 애니메이션 생성 전에
  ```ts
  // photos that failed to load are skipped (Phaser logs the load error)
  bakeFaces(this, FACE_URLS.map((_, i) => `face-photo-${i + 1}`).filter((k) => this.textures.exists(k)));
  ```

### I04. 적 생성 시 무작위 얼굴

- Related Files:
  - `app/src/entities/world.ts` :: `EnemyState` — `face: number` 필드 추가(주석: "photo face index (0 = alien), picked at spawn"); modify
  - `app/src/entities/enemies.ts` :: `spawnShip`, `onEnemyBulletHit` — modify

#### Details
- `spawnShip`:
  ```ts
  const face = pickFaceIndex(Math.random(), (world.scene.registry.get(FACE_COUNT_KEY) as number | undefined) ?? 0);
  enemy.setTexture(faceTextureKey(TEXTURES[kind], face));
  ```
  (import: `import { FACE_COUNT_KEY, faceTextureKey, pickFaceIndex } from '../logic/faces';` — enemies.ts는 BootScene을 import하지 않는다. `scene.registry`는 게임 전체가 공유하므로 BootScene이 넣은 값을 GameScene에서 읽을 수 있다.)
  - `state`에 `face` 저장.
- `onEnemyBulletHit` 방어형 텍스처 교체:
  ```ts
  enemy.setTexture(faceTextureKey(DEFENDER_TEXTURES[defenderRingLevel(st.shield.hitsLeft, st.shield.maxHits)], st.face));
  ```
- 그 밖에 적 텍스처를 `setTexture`하는 곳이 없는지 `grep -rn "setTexture(" src/entities` 로 확인한다(보스·탄은 해당 없음).

## Acceptance Criteria
- [ ] 사진이 없으면 모든 적 텍스처 키가 지금과 같고(`enemy`, `enemy-defender` …) 외계인 얼굴이 보인다.
- [ ] 사진 N장이 있으면 적마다 `@1`~`@N` 중 하나가 무작위로 붙고, 방어형은 방어막 단계가 바뀌어도 같은 사진을 유지한다.
- [ ] 구운 텍스처는 원본과 크기가 같고, 얼굴 창 안만 사진이며 창 밖은 원본 그대로다.
- [ ] `git status`에 `app/src/assets/faces/`의 사진이 나타나지 않는다(README.md만 추적).

## Validation
- `cd app && npx vitest run test/logic/faces.test.ts` — 통과
- `cd app && npm test && npm run build` — 통과(사진 0장에서도 `import.meta.glob`이 빈 객체로 빌드됨)
- `cd app && node e2e/run-all.mjs` — 전부 통과. `app/e2e/enemies.mjs` fps 체크 앞에 추가:
  ```js
  // photo faces: bake a solid test "photo" into every UFO, spawned enemies pick it and defenders keep it
  const faces = await t.page.evaluate(async () => {
    const s = window.__SKY_GAME__.scene.getScene('Game');
    const boot = await import('/src/scenes/BootScene.ts');
    const mod = await import('/src/entities/enemies.ts');
    const cv = s.textures.createCanvas('face-test', 40, 60); // non-square: cover crop
    cv.context.fillStyle = '#00ff00'; cv.context.fillRect(0, 0, 40, 60); cv.refresh();
    const c0 = s.registry.get('faceCount');
    boot.bakeFaces(s, ['face-test']);
    const base = s.textures.get('enemy').getSourceImage();
    const baked = s.textures.get('enemy@1').getSourceImage();
    const mid = s.textures.getPixel(36, 30, 'enemy@1'); // face window center (50, 42) x 0.72
    const corner = s.textures.getPixel(1, 1, 'enemy@1');
    const e = mod.spawnShip(s.world, 'defender', { x: 300, y: 300 });
    const k0 = e.texture.key;
    mod.onEnemyBulletHit(s.world, e, 1, 9001);
    const k1 = e.texture.key;
    e.disableBody(true, true);
    s.registry.set('faceCount', c0 ?? 0);
    return { c0: c0 ?? 0, same: base.width === baked.width && base.height === baked.height, mid: mid && [mid.r, mid.g, mid.b], cornerA: corner ? corner.alpha : 0, k0, k1 };
  });
  t.check('photo faces are baked into the face window and kept by defenders',
    faces.c0 === 0 && faces.same && faces.mid && faces.mid[1] > 200 && faces.mid[0] < 60 && faces.cornerA === 0
    && faces.k0 === 'enemy-defender@1' && faces.k1 === 'enemy-defender-s2@1', faces);
  ```
  (방어형 3칸 중 1번 맞으면 레벨 2 → `enemy-defender-s2@1`. 방어 거품 틴트 때문에 초록이 약간 섞이므로 g>200, r<60으로 느슨하게 본다 — 이 체크는 `enemy@1`(일반) 픽셀을 본다.)
- 수동: 아무 사진 2~3장을 `app/src/assets/faces/`에 넣고 dev 서버 재시작 → 적 얼굴 창에 사진이 무작위로 보이는지, `git status`에 안 잡히는지 확인 후 사진을 지운다.

## Commit Message
```text
feat(enemies): photo faces baked into the UFO window, random per enemy

Plan: 2026-12-09-ufo-enemies
Phase: P01-ufo-enemies
Task: T03-face-photos

- Photos in app/src/assets/faces (gitignored) are collected at build time and
  baked into every UFO texture as <key>@<n>; no photos = the alien face
- Each enemy picks a random photo at spawn; defenders keep it across shield stages
- faces.ts: texture key, random pick and cover crop helpers
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: bc542fb
