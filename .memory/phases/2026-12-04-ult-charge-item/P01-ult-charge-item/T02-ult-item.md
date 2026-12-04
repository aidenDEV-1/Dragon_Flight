# Task: T02 궁극기 사용권 아이템 (보라 ULT 아이콘) · 통합 검증

## Status: done

## Goal
네 번째 아이템 `ult`를 추가한다.
- **모양:** 보라색 상자에 별빛과 `ULT` 글자가 들어간 아이콘이다. 크기는 28px로 다른 아이템과 같다.
- **드롭:** 처치 드롭과 보너스 드롭에서 약 30개 중 1개(비중 3/103)로 나온다.
- **효과:** 먹으면 궁극기 사용권(`run.ultCharges`)이 1개 늘고 `ULT +1`이 뜬다.

마지막으로 e2e 12개 스위트를 모두 돌려 이 계획을 마무리한다.

## Decision Summary
- **D02:** `POWERUP_WEIGHTS = { power: 60, shield: 15, heal: 25, ult: 3 }`이다. 구간 순서는 공격 → 방패 → 회복 → 사용권이다. 기존 e2e 고정 난수(power 0.1, shield 0.7, heal 0.9)는 그대로 맞고, 사용권은 0.99로 고정한다.
- **D03:** 텍스처는 Graphics로 굽는다(글자도 사각형). 키는 `TextureKeys.PowerupUlt = 'powerup-ult'`이다.
- **선행 조건:** T01 완료. `RunState.ultCharges`와 R 처리가 있어야 한다.
- **공통 동작:** 자석 흡수, 회전 없음, 28px 판정은 다른 아이템과 같은 코드(`dropPowerup`, `updateMagnet`)로 자동 적용된다.

## Implementation

### I01. 규칙
- Related Files:
  - `app/src/logic/powerups.ts` :: `PowerupKind`, `POWERUP_WEIGHTS`, `pickPowerupKind`, `PowerupTarget`, `applyPowerup`; modify
#### Details
- `export type PowerupKind = 'power' | 'shield' | 'heal' | 'ult';`
- `export const POWERUP_WEIGHTS = { power: 60, shield: 15, heal: 25, ult: 3 } as const;`
- `pickPowerupKind` 교체:
  ```ts
  /** random ∈ [0, 1): power → shield → heal → ult over a total of 103 ([.9709, 1) is ult) */
  export function pickPowerupKind(random: number): PowerupKind {
    const w = POWERUP_WEIGHTS;
    const t = random * (w.power + w.shield + w.heal + w.ult);
    if (t < w.power) return 'power';
    if (t < w.power + w.shield) return 'shield';
    if (t < w.power + w.shield + w.heal) return 'heal';
    return 'ult';
  }
  ```
- `PowerupTarget`에 `ultCharges: number;`를 추가한다(`PowerupResult`는 extends라 자동 포함).
- `applyPowerup`:
  - `base`에 `ultCharges: target.ultCharges`를 추가한다.
  - switch에 case를 추가한다.
    ```ts
    case 'ult':
      return { ...base, ultCharges: target.ultCharges + 1, message: 'ULT +1' };
    ```

### I02. 텍스처 · GameScene
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys`; modify — `PowerupHeal: 'powerup-heal',` 다음에 `PowerupUlt: 'powerup-ult',`
  - `app/src/scenes/BootScene.ts` :: `burstPoints`(신규 헬퍼), `TEXTURES`; modify
  - `app/src/scenes/GameScene.ts` :: `POWERUP_TEXTURES`, `onPlayerGetPowerup`; modify
#### Details
- `BootScene.ts`의 `starPoints` 아래에 추가한다.
  ```ts
  /** n-point burst polygon (2n points, starting at the top). */
  function burstPoints(cx: number, cy: number, outer: number, inner: number, n: number): Phaser.Types.Math.Vector2Like[] {
    return Array.from({ length: n * 2 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const r = i % 2 ? inner : outer;
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
    });
  }
  ```
- `TEXTURES`의 `TextureKeys.PowerupHeal` 항목 다음에 추가한다. 공통 `itemBox`는 남색 상자라 쓰지 않고 보라 상자를 직접 그린다.
  ```ts
  {
    // ULT charge: purple box, white burst, pixel "ULT" plate (rects, not a font, so it stays crisp at 28px)
    key: TextureKeys.PowerupUlt,
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    draw: (g) => {
      g.fillStyle(0x2a1050, 1);
      g.fillRoundedRect(1, 1, 26, 26, 6);
      g.fillStyle(0xb388ff, 0.25);
      g.fillRoundedRect(3, 3, 22, 9, 4);
      g.lineStyle(2, 0xb388ff, 1);
      g.strokeRoundedRect(1, 1, 26, 26, 6);
      g.fillStyle(0xe1bee7, 0.55);
      g.fillPoints(burstPoints(14, 9, 7, 2, 4), true);
      g.fillStyle(0xffffff, 1);
      g.fillPoints(burstPoints(14, 9, 5, 1.5, 4), true);
      // plate
      g.fillStyle(0x4a148c, 1);
      g.fillRoundedRect(3, 15, 22, 10, 3);
      g.lineStyle(1, 0xffffff, 0.9);
      g.strokeRoundedRect(3.5, 15.5, 21, 9, 3);
      // U
      g.fillStyle(0xffffff, 1);
      g.fillRect(5, 17, 1.5, 6);
      g.fillRect(8.5, 17, 1.5, 6);
      g.fillRect(5, 21.5, 5, 1.5);
      // L
      g.fillRect(11.5, 17, 1.5, 6);
      g.fillRect(11.5, 21.5, 4, 1.5);
      // T
      g.fillRect(17, 17, 6, 1.5);
      g.fillRect(19.25, 17, 1.5, 6);
    },
  },
  ```
- `GameScene.ts`:
  - `POWERUP_TEXTURES`(Record라 누락 시 타입 에러)에 `ult: TextureKeys.PowerupUlt,`를 추가한다.
  - `onPlayerGetPowerup`: `applyPowerup`의 첫 인자 객체에 `ultCharges: this.run.ultCharges`를 추가한다. 결과 반영 줄들 다음에 `this.run.ultCharges = result.ultCharges;`를 추가한다.

### I03. 테스트 · e2e · 문서
- Related Files:
  - `app/test/logic/powerups.test.ts`; modify
    - `target` 헬퍼에 `ultCharges: 0,`을 추가한다(`PowerupTarget` 타입 충족).
    - `pickPowerupKind` 표를 교체한다(합 103 기준).
      ```ts
      [0, 'power'],
      [0.58, 'power'],
      [0.585, 'shield'],
      [0.728, 'shield'],
      [0.7285, 'heal'],
      [0.97, 'heal'],
      [0.971, 'ult'],
      [0.999, 'ult'],
      ```
    - 새 케이스:
      - `it('keeps the ULT item rare (about 1 in 30)', () => { const w = POWERUP_WEIGHTS; const total = w.power + w.shield + w.heal + w.ult; expect(w.ult / total).toBeCloseTo(3 / 103, 6); expect(w.ult / total).toBeLessThan(0.04); });`
      - `it('stores one ultimate charge per ULT item', () => { const r = applyPowerup({ ...target(), ultCharges: 2 }, 'ult', 0); expect(r.ultCharges).toBe(3); expect(r.message).toBe('ULT +1'); expect(r.powerLevel).toBe(1); });`
      - 기존 `power`, `shield`, `heal` 케이스에 `expect(r.ultCharges).toBe(0)`처럼 값이 보존되는지 한 줄씩 추가한다(최소 1개 케이스).
  - `app/e2e/weapon-powerups.mjs`; modify
    1. 아이콘 체크 루프 `for (const [kind, r, x] of [['power', 0.1, 60], ['shield', 0.7, 100], ['heal', 0.9, 140]])`에 `['ult', 0.99, 180]`을 추가한다. 이름은 그대로 두거나 `'item icons (incl. ULT) are upright 28px boxes'`로 바꾼다. 조건은 `Object.values(icons).every(...)`라 자동 포함된다. 추가로 `icons.ult.key === 'powerup-ult'`를 조건에 붙인다.
    2. 픽업 루프 다음의 `await t.page.screenshot({ path: \`${OUT}/weapon-powerups-shield.png\` });` 줄 바로 다음에 추가한다.
       ```js
       // ULT item: stores one charge
       await t.game((s) => { s.run.ultCharges = 0; const orig = Math.random; Math.random = () => 0.99; s.dropPowerup(s.player.x, s.player.y - 30); Math.random = orig; return 1; });
       await t.sleep(500);
       const ultPick = await t.game((s) => ({ charges: s.run.ultCharges, flash: s.hud.flashText.text, label: s.hud.ultChargeText.text }));
       t.check('pickup ult stores a charge', ultPick.charges === 1 && ultPick.flash === 'ULT +1' && ultPick.label === 'ULT ×1', ultPick);
       ```
       - 바로 다음 체크 `shield absorbs hit`는 `ultCharges`와 무관하다.
  - `README.md` :: `## 게임 규칙` 파워업 줄(55행); modify
    - `H 회복(체력 +1, 최대 3)` 다음에 `, ULT 궁극기 사용권 +1(쌓임, 게이지가 안 찼을 때 R로 1회 사용 — 게이지가 차 있으면 게이지 먼저)`를 추가한다.
    - 아이콘 안내 `분홍 + = 회복` 다음에 `, 보라 ULT = 궁극기 사용권`을 추가한다.
    - 비중 문구 `비중 공격 60% · 회복 25% · 보호막 15%`를 `비중 공격 58% · 회복 24% · 보호막 15% · 궁극기 사용권 3%`로 바꾼다(60/103, 25/103, 15/103, 3/103 반올림).
  - `README.md` :: `## 조작` 표의 R 줄; modify — `| R | 궁극기 (하단 게이지 100%일 때 또는 ULT 사용권 보유 시, 준비되면 \`R!\` 표시) |`

### I04. 통합 검증
- e2e 12개 스위트를 모두 돌린다. 이번 변경은 아이템 종류와 궁극기 입력에 걸쳐 있으므로 전체를 확인한다.
- 가끔 실패하는 기존 체크 2개(combat "2 unlock schedule", weapon-powerups "Lv1 shot count")가 실패하면 다시 돌려 확인하고 보고한다.

## Acceptance Criteria
- [ ] 보라 ULT 아이콘 아이템이 다른 아이템과 같은 28px로 떨어지고(회전 없음, 자석 흡수), 먹으면 사용권 +1과 `ULT +1`이 표시된다.
- [ ] 아이템 비중이 공격 60, 방패 15, 회복 25, 사용권 3(합 103)이다.
- [ ] `npm --prefix app run e2e` 12개 스위트 모두 PASS.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `npm --prefix app run e2e` — `all suites passed`
- 스크린샷 `app/e2e/out/items-icons.png`에서 ULT 아이콘 육안 확인

## Commit Message
```text
feat(powerups): add a rare ULT item that stores an ultimate charge

Plan: 2026-12-04-ult-charge-item
Phase: P01-ult-charge-item
Task: T02-ult-item

- purple 28px icon with a pixel ULT plate; weight 3 of 103 (about 1 in 30 drops)
- pickup adds one stored charge and flashes ULT +1
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
