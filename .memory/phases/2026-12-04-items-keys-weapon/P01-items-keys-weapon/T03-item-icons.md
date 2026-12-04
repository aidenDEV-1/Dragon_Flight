# Task: T03 아이템 네모 아이콘 · 코인 확대

## Status: done

## Goal
떨어지는 아이템 3종을 28×28 둥근 네모 상자 안에 종류별 아이콘이 든 모양으로 바꾼다.
- 파워업: 금색 총알 + 빨간 위쪽 화살표
- 방패: 파란 방패 + 흰 별
- 체력: 분홍 플러스

코인은 12px에서 18px로 키운다. 지금의 20px 단색 원은 무엇을 먹는지 알아보기 어렵기 때문이다.

## Decision Summary
- D03: 상자는 남색 `0x1a2340` 둥근 사각형(반경 6), 흰 광택 띠(alpha 0.12), 종류 색 테두리 2px이다. **회전하지 않는다**(사용자 정정): 아이콘이 항상 똑바로 서서 떨어진다(I03). 판정은 텍스처 크기 28×28을 따른다.
- D04: 코인은 18×18이고 상자가 없다. 자석·드롭 규칙은 그대로다.
- 자석·확률 변경은 T04가 담당한다(이 Task는 외형·회전만).
- 시안: 세션 scratchpad의 `items.png`(아래 도형과 같은 좌표로 그림).
- 텍스처는 BootScene `TEXTURES`의 Graphics로 굽는 기존 관례를 따른다. 키는 바꾸지 않는다(`Powerup`, `PowerupShield`, `PowerupHeal`, `Coin`).

## Implementation

### I01. 아이템 텍스처
- Related Files:
  - `app/src/scenes/BootScene.ts` :: `TEXTURES`의 `TextureKeys.Powerup` / `PowerupShield` / `PowerupHeal` 항목, `itemBox`·`starPoints`(신규 파일 내부 함수); modify
  - `app/src/config/constants.ts` :: `COLORS.powerup`; modify — 값 `0x66bb6a` → `0xffc107`. 파워업 테두리가 금색이 된다. 사용처가 BootScene뿐인지 `grep -rn "COLORS.powerup" app/src`로 확인하고, 다른 사용처가 있으면 그 의미에 맞는지 점검한다.
#### Details
- 상수(파일 내부): `const ITEM_SIZE = 28;`
- 공통 상자:
  ```ts
  /** Rounded dark box with a gloss band and a colored rim; icons draw on top. */
  function itemBox(g: Phaser.GameObjects.Graphics, rim: number): void {
    g.fillStyle(0x1a2340, 1);
    g.fillRoundedRect(1, 1, 26, 26, 6);
    g.fillStyle(0xffffff, 0.12);
    g.fillRoundedRect(3, 3, 22, 9, 4);
    g.lineStyle(2, rim, 1);
    g.strokeRoundedRect(1, 1, 26, 26, 6);
  }

  /** 5-point star polygon (10 points, starting at the top). */
  function starPoints(cx: number, cy: number, outer: number, inner: number): Phaser.Types.Math.Vector2Like[] {
    return Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? inner : outer;
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
    });
  }
  ```
- 파워업 (`TextureKeys.Powerup`, 28×28):
  ```ts
  draw: (g) => {
    itemBox(g, COLORS.powerup);         // 0xffc107
    // bullet: round tip + body + highlight + brass base
    g.fillStyle(0xffc107); g.fillCircle(10, 10, 4); g.fillRect(6, 10, 8, 10);
    g.fillStyle(0xfff59d); g.fillRect(7, 8, 2, 10);
    g.fillStyle(0xb8860b); g.fillRect(6, 19, 8, 3);
    // red up arrow
    g.fillStyle(0xff3d00); g.fillTriangle(15, 15, 25, 15, 20, 8); g.fillRect(18, 15, 4, 8);
  },
  ```
- 방패 (`TextureKeys.PowerupShield`, 28×28):
  ```ts
  draw: (g) => {
    itemBox(g, COLORS.shield);          // 0x4fc3f7
    g.fillStyle(0x1e88e5);
    g.fillPoints([{ x: 14, y: 4 }, { x: 23, y: 7 }, { x: 22, y: 15 }, { x: 14, y: 23 }, { x: 6, y: 15 }, { x: 5, y: 7 }], true);
    g.fillStyle(0x64b5f6);
    g.fillPoints([{ x: 14, y: 6 }, { x: 21, y: 8.5 }, { x: 20, y: 14.5 }, { x: 14, y: 21 }, { x: 8, y: 14.5 }, { x: 7, y: 8.5 }], true);
    g.fillStyle(0xffffff);
    g.fillPoints(starPoints(14, 13, 5, 2.2), true);
  },
  ```
- 체력 (`TextureKeys.PowerupHeal`, 28×28):
  ```ts
  draw: (g) => {
    itemBox(g, COLORS.heal);            // 0xf06292
    g.fillStyle(0xffffff); g.fillRect(11, 6, 6, 16); g.fillRect(6, 11, 16, 6);
    g.fillStyle(COLORS.heal); g.fillRect(12.5, 7.5, 3, 13); g.fillRect(7.5, 12.5, 13, 3);
  },
  ```
- 세 항목 모두 `width: ITEM_SIZE, height: ITEM_SIZE`다.

### I02. 코인 텍스처
- Related Files:
  - `app/src/scenes/BootScene.ts` :: `TEXTURES`의 `TextureKeys.Coin`; modify
#### Details
- 기존 12×12 항목을 교체한다.
  ```ts
  {
    key: TextureKeys.Coin,
    width: 18,
    height: 18,
    draw: (g) => {
      g.fillStyle(0xffa000); g.fillCircle(9, 9, 9);          // darker rim
      g.fillStyle(COLORS.coin); g.fillCircle(9, 9, 7);       // 0xffca28 face
      g.fillStyle(0xfff8e1); g.fillRect(8, 5, 2, 8);         // mark
      g.fillStyle(0xffffff, 0.8); g.fillCircle(6, 6, 1.5);   // shine
    },
  },
  ```

### I03. 회전 제거 · 판정 리셋 확인
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `dropPowerup`; modify, `dropCoins`; read-only (필요 시 modify)
#### Details
- `dropPowerup`의 `powerup.setAngularVelocity(90);` → `powerup.setAngularVelocity(0).setRotation(0);`
  - 풀에서 재사용하는 스프라이트는 이전 회전각을 그대로 가지고 있다. 기울어진 채 다시 나오지 않도록 `setRotation(0)`을 함께 호출한다.
- `powerups`와 `coins` 그룹은 `defaultKey`로 만들어진다. 그룹 생성 시 body가 텍스처 크기(28×28, 18×18)로 잡히고, 세 아이템 텍스처의 크기가 모두 같으므로 `setTexture` 교체로 판정이 어긋나지 않는다. 그래서 코드 수정은 필요 없다.
- e2e로 body 크기를 확인한다(I04). 기대와 다르면 `dropPowerup`의 `powerup.setTexture(...)` 뒤에 `powerup.setBodySize(powerup.width, powerup.height, true);`를 추가한다. 코인도 같은 방식으로 `dropCoins`에서 처리한다.

### I04. e2e · 문서
- Related Files:
  - `app/e2e/coins.mjs`; modify — 파일 끝 `await t.finish()` 앞에 넣으면 GameOver 이후라 Game 씬 데이터가 없다. 그래서 **2번 체크(magnet pickup) 직후**에 추가한다.
    ```js
    // bigger coin: 18px texture and body
    await isolate();
    await killNormalWith([0.99, 0.1]);
    const coinSize = await t.game((s) => { const c = s.coins.getChildren().find((x) => x.active); return { w: c.width, h: c.height, bw: c.body.width, bh: c.body.height }; });
    t.check('coin is 18px', coinSize.w === 18 && coinSize.h === 18 && coinSize.bw === 18 && coinSize.bh === 18, coinSize);
    ```
  - `app/e2e/weapon-powerups.mjs`; modify — `// powerups: drop each kind on the player` 루프 **앞**에 추가한다.
    ```js
    // item icons: 28px boxes for every kind, upright (no spin)
    const icons = await t.game((s) => {
      const out = {};
      for (const [kind, r] of [['power', 0.1], ['shield', 0.7], ['heal', 0.9]]) {
        const orig = Math.random; Math.random = () => r; s.dropPowerup(60, 100); Math.random = orig;
        const p = s.powerups.getChildren().filter((x) => x.active).pop();
        out[kind] = { key: p.texture.key, w: p.width, h: p.height, bw: p.body.width, bh: p.body.height, spin: p.body.angularVelocity, rot: p.rotation };
        p.disableBody(true, true);
      }
      return out;
    });
    await t.page.screenshot({ path: `${OUT}/items-icons.png` });
    t.check('item icons are upright 28px boxes', Object.values(icons).every((i) => i.w === 28 && i.h === 28 && i.bw === 28 && i.bh === 28 && i.spin === 0 && i.rot === 0), icons);
    ```
    - `pickPowerupKind`의 비율(P60/S25/H15)에 따라 0.1은 power, 0.7은 shield, 0.9는 heal이다. 기존 픽업 루프와 같은 스텁 값이다.
    - 스크린샷 시점에는 아이템을 이미 끈 상태다. 아이콘을 육안으로 확인하려면 `disableBody` 전에 `items-icons.png`를 찍도록 순서를 조정해도 된다. 실행자가 판단하되, 체크 로직은 위와 같아야 한다.
  - `README.md` :: `## 게임 규칙`; modify
    - 파워업 설명에 아이콘 안내를 추가한다: `아이템은 네모 아이콘으로 떨어짐: 금색 총알+화살표 = 공격(P), 파란 방패 = 방패(S), 분홍 + = 체력(H)`. 기존 문구 안의 P/S/H 표기는 유지한다.

## Acceptance Criteria
- [ ] 파워업·방패·체력이 28px 둥근 네모 아이콘으로 **회전 없이 똑바로** 떨어진다. 스크린샷 `items-icons.png`를 육안으로 확인한다.
- [ ] 아이템 판정이 28×28, 코인이 18×18이다.
- [ ] 코인 자석 흡수와 픽업 동작이 그대로다(coins e2e PASS).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs weapon-powerups coins combat` — PASS (전체 스위트는 T04에서)

## Commit Message
```text
feat(items): draw pickups as rounded icon boxes and enlarge coins

Plan: 2026-12-04-items-keys-weapon
Phase: P01-items-keys-weapon
Task: T03-item-icons

- power: gold bullet with a red up arrow; shield: blue shield with a star; heal: pink plus
- 28px boxes fall upright without spinning; coins grow from 12px to 18px
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 1288a4a
