# Task: T01 두꺼운 주황 초승달 텍스처 · look ID 교체

## Status: done

## Goal
Lv9~21 초승달 탄을 끝이 뾰족한 주황 초승달로 바꾼다. 너비 14px, 중앙 띠 두께 7px, 휘어짐은 기존과 같다. Lv14/15/16+는 주황적/붉은주황/진홍으로 진해지고 glow도 커진다.

지금 탄은 "손톱만 해서" 강화 공격으로 보이지 않는다. 판정 크기와 밸런스는 바꾸지 않는다.

## Decision Summary
- D01, D02: 모양은 반지름 7인 원 두 개를 7px 어긋나게 겹친 lune이다. 색은 레벨별 4단계다. 기존 하늘·보라·금색과 16→20px 너비 증가는 폐기한다.
- D03: glow는 Graphics로 텍스처에 굽는다(셰이더 FX 금지). 텍스처에 여백(pad) 5px이 생기지만 물리 body는 14×11, offset (5,5)로 고정한다.
- D04: 피해, 관통, 줄 수, `LINE_SPACING_PX = 10`, 연사 속도는 그대로다.
- D05: look ID를 `crescentSky`/`crescentViolet`/`crescentGold` → `crescentEmber`/`crescentBlaze`/`crescentInferno`로 바꾼다.

## Implementation

### I01. 외형 설정 모듈 (신규)
- Related Files:
  - `app/src/config/crescent.ts` :: `CRESCENT_GEOM`, `CRESCENT_TEXTURE`, `CRESCENT_STYLES`, `isCrescentLook` — 초승달 기하·색·glow 단일 출처. BootScene(텍스처)과 GameScene(body, 이후 T02/T03 tint)이 함께 쓴다; new
  - `app/src/config/constants.ts` :: `COLORS.crescent*`; modify — `crescent`, `crescentSky`, `crescentViolet`, `crescentGold` 4개 키를 **삭제**한다. 다른 사용처는 BootScene뿐이며 I02에서 교체한다.
#### Details
- **Signatures & Types** (Phaser import 금지, logic 타입은 `import type`만):
  ```ts
  import type { BulletLook } from '../logic/weapon';

  export type CrescentLook = Extract<BulletLook, 'crescent' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno'>;

  export interface CrescentStyle {
    color: number;
    /** glow 레이어: [lineWidth, alpha], 바깥(넓은 것)부터. 최대 lineWidth/2 ≤ pad */
    glow: ReadonlyArray<readonly [number, number]>;
    /** 윗면 흰 하이라이트 호 */
    rim: { width: number; alpha: number };
  }

  /** 반지름 7 원에서 같은 반지름 원을 7px 아래로 빼낸 lune. 높이 ≈ 10.5, 너비 14 */
  export const CRESCENT_GEOM = { radius: 7, offset: 7, pad: 5, bodyWidth: 14, bodyHeight: 11 } as const;
  /** 텍스처 = 본체 + 사방 pad */
  export const CRESCENT_TEXTURE = {
    width: CRESCENT_GEOM.radius * 2 + CRESCENT_GEOM.pad * 2,   // 24
    height: CRESCENT_GEOM.bodyHeight + CRESCENT_GEOM.pad * 2,  // 21
  } as const;

  export const CRESCENT_STYLES: Record<CrescentLook, CrescentStyle> = {
    crescent:        { color: 0xff9800, glow: [[6, 0.18]],                          rim: { width: 1.2, alpha: 0.75 } }, // Lv9-13
    crescentEmber:   { color: 0xff6d00, glow: [[8, 0.15], [4, 0.3]],                rim: { width: 1.2, alpha: 0.75 } }, // Lv14
    crescentBlaze:   { color: 0xff3d00, glow: [[10, 0.14], [6, 0.25], [3, 0.4]],    rim: { width: 1.2, alpha: 0.75 } }, // Lv15
    crescentInferno: { color: 0xe53935, glow: [[10, 0.2], [6, 0.32], [3, 0.5]],     rim: { width: 1.8, alpha: 1 } },    // Lv16-21
  };

  export function isCrescentLook(look: BulletLook): look is CrescentLook {
    return look in CRESCENT_STYLES;
  }
  ```

### I02. 텍스처 생성
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys`; modify
    - `CrescentSky: 'bullet-crescent-sky'` → `CrescentEmber: 'bullet-crescent-ember'`
    - `CrescentViolet` → `CrescentBlaze: 'bullet-crescent-blaze'`
    - `CrescentGold` → `CrescentInferno: 'bullet-crescent-inferno'`
    - `Crescent: 'bullet-crescent'`는 유지한다. 모든 키가 `bullet-crescent` 접두사를 유지해야 e2e `weapon-powerups`의 `startsWith('bullet-crescent')` 판정이 그대로 통과한다.
  - `app/src/scenes/BootScene.ts` :: `crescentTexture`, `TEXTURES`; modify
#### Details
- `crescentTexture(key: string, style: CrescentStyle): TextureSpec`로 시그니처를 바꾼다(기존 `(key, w, color)` 대체).
  - 크기: `width = CRESCENT_TEXTURE.width (24)`, `height = CRESCENT_TEXTURE.height (21)`
  - 원 중심: `cx = CRESCENT_TEXTURE.width / 2 = 12`, `cy = pad + radius = 12`, `r = 7`, `d = offset = 7`
  - lune 경로 헬퍼(파일 내부 함수):
    ```ts
    function lunePath(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, d: number): void {
      g.beginPath();
      // 바깥 원: 왼쪽 끝(150°)에서 시계 방향으로 꼭대기(270°)를 지나 오른쪽 끝(390° = 30°)까지
      g.arc(cx, cy, r, (5 * Math.PI) / 6, (13 * Math.PI) / 6, false);
      // 안쪽 원(중심 d만큼 아래): 오른쪽 끝(330°)에서 반시계로 꼭대기를 지나 왼쪽 끝(210°)까지
      g.arc(cx, cy + d, r, (11 * Math.PI) / 6, (7 * Math.PI) / 6, true);
      g.closePath();
    }
    ```
    - 이 각도는 `r === d === 7`일 때만 끝점이 맞는다. 두 원의 교점은 y = cy + d/2, x = cx ± √(r² − d²/4) ≈ ±6.06이고, 바깥 원 기준 각 ±30°(π/6, 5π/6), 안쪽 원 기준 각 210°/330°다.
    - geom 값을 바꾸면 각도도 다시 계산해야 한다는 주석을 남긴다.
  - draw 순서:
    1. glow: `for (const [w, a] of style.glow) { g.lineStyle(w, style.color, a); lunePath(g, cx, cy, r, d); g.strokePath(); }`
    2. 본체: `g.fillStyle(style.color, 1); lunePath(...); g.fillPath();`
    3. rim: `g.lineStyle(style.rim.width, 0xffffff, style.rim.alpha); g.beginPath(); g.arc(cx, cy, r - 0.8, Math.PI * 1.2, Math.PI * 1.8, false); g.strokePath();`
- `TEXTURES` 배열의 crescent 4줄을 교체한다:
  ```ts
  crescentTexture(TextureKeys.Crescent, CRESCENT_STYLES.crescent),
  crescentTexture(TextureKeys.CrescentEmber, CRESCENT_STYLES.crescentEmber),
  crescentTexture(TextureKeys.CrescentBlaze, CRESCENT_STYLES.crescentBlaze),
  crescentTexture(TextureKeys.CrescentInferno, CRESCENT_STYLES.crescentInferno),
  ```
- **주의:** `BootScene.create`는 `if (this.textures.exists(spec.key)) continue;`로 이미 있는 키를 건너뛴다. 키 이름이 바뀌므로 새 텍스처는 정상 생성된다. 개발 서버는 HMR 후 전체 새로고침으로 확인한다.

### I03. 무기 look ID 교체
- Related Files:
  - `app/src/logic/weapon.ts` :: `BulletLook`, `CRESCENT_BY_LEVEL`, `buildSpec`; modify
#### Details
- `export type BulletLook = 'bolt4' | 'bolt5' | 'bolt6' | 'bolt7' | 'crescent' | 'crescentEmber' | 'crescentBlaze' | 'crescentInferno';`
- `CRESCENT_BY_LEVEL`: `14: { look: 'crescentEmber', damage: 3.5 }`, `15: { look: 'crescentBlaze', damage: 4.0 }`, `16: { look: 'crescentInferno', damage: 4.5 }`. 피해 값은 바꾸지 않는다.
- `buildSpec`의 Lv17+ 분기: `look: 'crescentInferno'`(기존 `'crescentGold'`).

### I04. GameScene 매핑 · 판정 고정
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `BULLET_TEXTURES`, `fireWeapon`; modify
#### Details
- `BULLET_TEXTURES`:
  ```ts
  crescent: TextureKeys.Crescent,
  crescentEmber: TextureKeys.CrescentEmber,
  crescentBlaze: TextureKeys.CrescentBlaze,
  crescentInferno: TextureKeys.CrescentInferno,
  ```
- `fireWeapon` 루프 안의 `bullet.setBodySize(bullet.width, bullet.height, true);`를 다음으로 교체한다:
  ```ts
  const body = bullet.body as Phaser.Physics.Arcade.Body;
  if (isCrescentLook(spec.look)) {
    // texture has a glow pad: keep the hitbox on the crescent itself
    body.setSize(CRESCENT_GEOM.bodyWidth, CRESCENT_GEOM.bodyHeight, false);
    body.setOffset(CRESCENT_GEOM.pad, CRESCENT_GEOM.pad);
  } else {
    bullet.setBodySize(bullet.width, bullet.height, true);
  }
  ```
  - **함정:** `setSize(..., false)`는 offset을 바꾸지 않는다. 풀에서 재사용한 탄이 이전 offset(예: 볼트의 0,0이나 펫 유도탄의 중앙 정렬값)을 물려받으므로 `setOffset`을 반드시 함께 호출한다.
  - `firePetVolley`의 `setBodySize(..., true)`는 center=true라 offset을 다시 계산하므로 그대로 둔다.
- import 추가: `import { CRESCENT_GEOM, isCrescentLook } from '../config/crescent';`

### I05. 테스트 · 문서
- Related Files:
  - `app/test/logic/weapon.test.ts`; modify — look 표 `[14,'crescentEmber'], [15,'crescentBlaze'], [16,'crescentInferno'], [21,'crescentInferno']`.
  - `app/test/config/crescent.test.ts`; new
    - `CRESCENT_TEXTURE`가 `{ width: 24, height: 21 }`이다.
    - 각 style의 `max(glow lineWidth)/2 ≤ CRESCENT_GEOM.pad`(glow가 텍스처 밖으로 잘리지 않음).
    - `bodyWidth === radius*2`.
    - `isCrescentLook('crescentInferno') === true`, `isCrescentLook('bolt7') === false`.
    - 레벨 9~21의 `getWeaponSpec(lv).look`이 모두 `isCrescentLook`.
    - 4개 색이 서로 다르다.
  - `app/e2e/effects.mjs`; new — 이 Task에서는 "초승달 외형" 체크만 만든다. T02/T03이 같은 파일에 체크를 추가한다.
    ```js
    // Crescent look (Lv9-21 texture keys + glow-padded texture with a 14x11 hitbox); T02 muzzle flash, T03 hit sparks append below.
    import { open, OUT } from './lib.mjs';
    const t = await open();
    await t.start();
    const isolate = () => t.game((s) => {
      s.enemies.getChildren().forEach((e) => e.active && e.disableBody(true, true));
      s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
      s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
      s.run.spawnAccumulatorMs = -1e12;
      s.run.health = { ...s.run.health, invincibleUntilMs: 1e12 };
      s.player.setPosition(240, 700);
      return 1;
    });
    const fireAt = (lv) => t.game((s, lv) => { s.playerBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.run.powerLevel = lv; s.run.nextFireAtMs = 0; return 1; }, lv);
    await isolate();
    for (const [lv, key] of [[9, 'bullet-crescent'], [14, 'bullet-crescent-ember'], [15, 'bullet-crescent-blaze'], [16, 'bullet-crescent-inferno'], [21, 'bullet-crescent-inferno']]) {
      await fireAt(lv);
      await t.sleep(40);
      const st = await t.game((s) => {
        const b = s.playerBullets.getChildren().find((x) => x.active && !x.getData('homing'));
        return { key: b.texture.key, w: b.width, h: b.height, bw: b.body.width, bh: b.body.height, ox: b.body.offset.x, oy: b.body.offset.y };
      });
      t.check(`Lv${lv} crescent texture + 14x11 hitbox`, st.key === key && st.w === 24 && st.h === 21 && st.bw === 14 && st.bh === 11 && st.ox === 5 && st.oy === 5, st);
      if (lv === 9 || lv === 16) { await t.sleep(200); await t.page.screenshot({ path: `${OUT}/effects-crescent-lv${lv}.png` }); }
    }
    // a bolt fired after a crescent must not keep the crescent's offset (pooled sprite)
    await fireAt(5);
    await t.sleep(40);
    const bolt = await t.game((s) => { const b = s.playerBullets.getChildren().find((x) => x.active && !x.getData('homing')); return { bw: b.body.width, bh: b.body.height, ox: b.body.offset.x, oy: b.body.offset.y }; });
    t.check('bolt hitbox reset after crescents', bolt.bw === 4 && bolt.bh === 14 && bolt.ox === 0 && bolt.oy === 0, bolt);
    await t.finish();
    ```
  - `app/e2e/run-all.mjs` :: `suites`; modify — `'dash', 'coins', 'effects', 'combat'` 순서로 `'effects'`를 `'combat'` 앞에 추가한다(12개).
  - `README.md` :: `## 게임 규칙` 무기 줄; modify
    - `하늘·보라·금색 초승달(14~16, 피해 3.5~4.5)` → `불꽃색으로 진해지는 초승달(14~16: 주황적→붉은주황→진홍, 피해 3.5~4.5)`
    - `관통 초승달 탄 1~5줄(9~13, 피해 3.0)` → `관통 주황 초승달 탄 1~5줄(9~13, 피해 3.0)`
  - `README.md` :: `## 브라우저 검증 (e2e)`; modify
    - 89행 `# 전체 11개 묶음 (약 7분)` → `# 전체 12개 묶음 (약 7분)`
    - 90행 묶음 목록에서 `coins, combat` → `coins, effects, combat`

## Acceptance Criteria
- [ ] Lv9 초승달이 기체(32px) 옆에서 두꺼운 주황 초승달로 보인다(스크린샷 `effects-crescent-lv9.png` 육안 확인).
- [ ] Lv14/15/16/21의 텍스처 키가 ember/blaze/inferno/inferno이고, 모든 초승달 body가 14×11, offset (5,5)이다.
- [ ] 초승달 뒤에 쏜 볼트의 body가 4×14, offset (0,0)으로 돌아온다.
- [ ] `crescentSky`/`Violet`/`Gold`와 `COLORS.crescent*` 참조가 코드에 남아 있지 않다(`grep -rn "crescentSky\|crescentViolet\|crescentGold\|CrescentSky\|CrescentViolet\|CrescentGold" app/src app/test app/e2e` 결과 없음).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs effects weapon-powerups sniper` — 모두 PASS

## Commit Message
```text
feat(weapon): draw thick orange crescents that deepen to flame colors at Lv14-16

Plan: 2026-12-04-crescent-visual
Phase: P01-crescent-visual
Task: T01-crescent-texture

- 14px pointed lune with a 7px band and baked glow; hitbox stays 14x11
- looks renamed to crescentEmber/Blaze/Inferno; damage and spacing unchanged
- new effects e2e suite checks texture keys and pooled hitbox resets
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 768fc06
