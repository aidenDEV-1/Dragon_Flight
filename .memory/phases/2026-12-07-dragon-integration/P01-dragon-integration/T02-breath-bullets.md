# Task: T02 브레스 탄 그림 교체 · 불꽃 색 정리 · 요새 모브 라임 그린

## Status: done

## Goal
내 탄 그림을 Codex 브레스로 바꾼다.
- **Lv1~8:** 흰·파랑 캡슐
- **Lv9 이후:** 보라 브레스(부채꼴 초승달 대체)

줄 수·피해·관통·연사·**판정 크기는 그대로**다. 발사 섬광과 히트 스파크 색도 새 탄 색(파랑 계열 / 보라 계열)에 맞춘다. 내 보라 탄과 섞이지 않도록 요새 모브와 그 탄을 자홍에서 라임 그린으로 바꾼다.

## Decision Summary
- **D02(2026-12-05) 매핑:** 기존 look ID와 텍스처 키는 그대로 두고, **같은 키로 이미지를 로드**한다. 그러면 BootScene이 도형 그리기를 건너뛰어 `BULLET_TEXTURES`·`weapon.ts`를 고칠 필요가 없다.

| look | 텍스처 키 | 이미지(T01 스크립트 결과) | 크기 | 판정(가로×세로, 위쪽 기준) |
| :--- | :--- | :--- | :--- | :--- |
| bolt4 (Lv1~5) | `TextureKeys.PlayerBullet` | `breath-early-1.png` | 8×24 | 4×14 |
| bolt5 (Lv6) | `PlayerBolt5` | `breath-early-6.png` | 10×26 | 5×14 |
| bolt6 (Lv7) | `PlayerBolt6` | `breath-early-7.png` | 12×28 | 6×14 |
| bolt7 (Lv8) | `PlayerBolt7` | `breath-early-8.png` | 14×30 | 7×14 |
| crescent·crescentAmber·crescentOrange (Lv9~13) | `Crescent`, `CrescentAmber`, `CrescentOrange` | `breath-evo-9.png` | 16×40 | 14×11 |
| crescentEmber (Lv14) | `CrescentEmber` | `breath-evo-14.png` | 17×42 | 14×11 |
| crescentBlaze (Lv15) | `CrescentBlaze` | `breath-evo-15.png` | 18×44 | 14×11 |
| crescentInferno (Lv16~21) | `CrescentInferno` | `breath-evo-16.png` | 20×46 | 14×11 |

  - 판정 크기는 기존 볼트(4~7×14)와 초승달(14×11)과 같다. 판정은 탄 **위쪽(앞머리)**에 둔다: 가로 중앙, 위에서 2px.
  - 광선(beam8/11/14)과 펫 탄은 그대로다.
- **D03:** 요새 모브 `#76ff03` 계열로 바꾼다.

## Implementation

### I01. 로드 · 판정
- Related Files:
  - `app/src/scenes/BootScene.ts` :: `preload`(T01에서 생성), `TEXTURES`; modify
  - `app/src/config/crescent.ts` :: `CRESCENT_GEOM`, `CRESCENT_TEXTURE`, `CRESCENT_STYLES`; modify
  - `app/src/scenes/GameScene.ts` :: `fireWeapon` body 설정, `BULLET_BODIES`(신규 상수); modify
#### Details
- `preload()`에 위 표의 8개 이미지를 키별로 `this.load.image`한다. `Crescent`·`CrescentAmber`·`CrescentOrange` 세 키는 같은 파일(`breath-evo-9.png`)을 가리킨다.
- `TEXTURES`에서 볼트 생성(`TextureKeys.PlayerBullet` 항목, `boltTexture(...)` 3줄)과 초승달 생성(`crescentTexture(...)` 6줄)을 삭제한다. `boltTexture`·`crescentTexture`·`lunePath` 함수도 쓰이지 않으면 삭제한다(`grep`).
- `crescent.ts`:
  - `CRESCENT_GEOM`, `CRESCENT_TEXTURE`는 더 이상 쓰이지 않으면 삭제한다(`grep -rn "CRESCENT_GEOM\|CRESCENT_TEXTURE" app/src app/test`).
  - `CRESCENT_STYLES`는 **색(섬광·스파크용)만** 남기고, 보라 브레스에 맞게 바꾼다. `glow`·`rim` 필드를 지우면 `CrescentStyle` 타입도 `{ color: number }`로 줄인다.
    ```ts
    crescent: { color: 0xe9d5ff },        // Lv9
    crescentAmber: { color: 0xd8b4fe },   // Lv10-11
    crescentOrange: { color: 0xc084fc },  // Lv12-13
    crescentEmber: { color: 0xa855f7 },   // Lv14
    crescentBlaze: { color: 0x9333ea },   // Lv15
    crescentInferno: { color: 0xd946ef }, // Lv16-21
    ```
- `GameScene.ts`:
  - 상수:
    ```ts
    /** player bullet hitbox (w×h) on the front of each breath sprite; same sizes as the old bolts/crescents */
    const BULLET_BODIES: Partial<Record<BulletLook, { w: number; h: number }>> = {
      bolt4: { w: 4, h: 14 }, bolt5: { w: 5, h: 14 }, bolt6: { w: 6, h: 14 }, bolt7: { w: 7, h: 14 },
      crescent: { w: 14, h: 11 }, crescentAmber: { w: 14, h: 11 }, crescentOrange: { w: 14, h: 11 },
      crescentEmber: { w: 14, h: 11 }, crescentBlaze: { w: 14, h: 11 }, crescentInferno: { w: 14, h: 11 },
    };
    ```
  - `fireWeapon`의 body 분기(현재 `if (isCrescentLook(spec.look)) { body.setSize(CRESCENT_GEOM...); body.setOffset(CRESCENT_GEOM.pad, ...) } else { bullet.setBodySize(bullet.width, bullet.height, true); }`)를 교체한다.
    ```ts
    const body = bullet.body as Phaser.Physics.Arcade.Body;
    const hb = BULLET_BODIES[spec.look];
    if (hb) {
      // breath sprites are larger than their hitbox: keep the old bolt/crescent hitbox on the front of the breath
      body.setSize(hb.w, hb.h, false); // setSize also clears isCircle (pooled pet shots)
      body.setOffset((bullet.width - hb.w) / 2, 2);
    } else {
      bullet.setBodySize(bullet.width, bullet.height, true); // beams
    }
    ```
  - 색: `COLORS.playerBullet`(Lv1~8 스파크·섬광 기본색)를 `0xfff176` → `0x80d8ff`로 바꾼다(`constants.ts`).

### I02. 요새 모브 색
- Related Files:
  - `app/src/scenes/BootScene.ts` :: `TextureKeys.EnemyDrone`, `TextureKeys.EnemyBulletDrone` 항목; modify
#### Details
- 드론 텍스처: `0x4a148c` → `0x33691e`(몸체), `0xe040fb` → `0x76ff03`(안쪽), `0xf3e5f5` → `0xf1f8e9`(총열). 흰 코어는 그대로다.
- 드론 탄: `0xe040fb`(alpha 0.35 원과 본체 원) → `0x76ff03`. 흰 코어는 그대로다.
- 주석의 "magenta"를 "lime"으로 고친다.

### I03. 테스트 · e2e · 문서
- Related Files:
  - `app/test/config/crescent.test.ts`; modify
    - 텍스처·glow·pad 관련 케이스(`pads a 14px crescent`, `keeps every glow layer inside the pad`)는 삭제한다.
    - `tells crescents from bolts`, `uses a different color for each level band`(6색)는 유지한다.
  - `app/e2e/effects.mjs`; modify
    - 외형 체크 `Lv${lv} crescent texture + 14x11 hitbox`: 기대 텍스처 크기 `st.w === 24 && st.h === 21`을 레벨별 이미지 크기로 바꾼다. 9·10·12 → 16×40, 14 → 17×42, 15 → 18×44, 16·21 → 20×46.
      - 표로 넘긴다: `[[9,'bullet-crescent',16,40],[10,'bullet-crescent-amber',16,40],...]`
      - 판정 `bw===14 && bh===11`은 유지한다. 오프셋은 `ox === (w-14)/2 && oy === 2`다.
    - `bolt hitbox reset after crescents`: 기대 `bw 4, bh 14, ox 0, oy 0` → `ox === 2, oy === 2`(8×24 이미지에서 4×14를 가운데·위에서 2px)
    - 섬광 체크 `Lv9 muzzle flash`: 기대 tint `0xffb74d` → `0xe9d5ff`
    - 스파크 체크: `sparkOnHit(1, 0xfff176)` → `0x80d8ff`(이름 `yellow sparks` → `blue sparks`), `sparkOnHit(9, 0xffb74d)` → `0xe9d5ff`(이름 `orange` → `violet`)
    - 스크린샷 `effects-crescent-lv9.png`, `-lv16.png`로 보라 브레스를 육안 확인한다.
  - `app/e2e/weapon-powerups.mjs`: 텍스처 키 접두사 판정(`startsWith('bullet-crescent')`)은 키가 같아 그대로 통과한다.
  - `README.md` :: `## 게임 규칙` 무기 줄; modify — 탄 묘사를 그림에 맞게 바꾼다.
    - `1~5줄(1~5) → 5줄 굵은 탄(6~8 ...)` → `캡슐 브레스 1~5줄(1~5) → 5줄 굵은 캡슐(6~8 ...)`
    - `관통 주황 초승달 탄 ...`과 `불꽃색으로 진해지는 초승달(...)` → `관통 보라 브레스 3·3·4·4·5줄(9~13, 피해 3.0~3.4) → 더 강해지는 보라 브레스(14~16, 피해 3.5~4.5)`
    - 요새 모브 줄: `자홍색` → `라임색`

## Acceptance Criteria
- [ ] Lv1~8은 흰·파랑 캡슐, Lv9 이후는 보라 브레스로 보이고, 판정 크기는 이전과 같다.
- [ ] 섬광·스파크 색이 새 탄 색과 맞다.
- [ ] 요새 모브와 그 탄이 라임 그린이다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs effects weapon-powerups boss-fortress sniper` — PASS

## Commit Message
```text
feat(weapon): draw player shots as capsule and violet breath sprites

Plan: 2026-12-07-dragon-integration
Phase: P01-dragon-integration
Task: T02-breath-bullets

- same texture keys load the breath images; hitboxes stay at the old bolt/crescent sizes on the breath's front
- spark/flash colors follow the new shots; fortress drones turn lime to stay apart from the violet breath
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
