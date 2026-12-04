# Task: T04 아이템 자석 흡수 · 회복 비중 상향 · 통합 검증

## Status: done

## Goal
파워업·방패·체력 아이템도 코인처럼 기체 60px 안에 들어오면 끌려오게 한다. 지금은 코인만 끌려온다. 또 회복이 방패보다 자주 나오도록 종류 비중을 P60/S25/H15에서 **P60/S15/H25**로 바꾼다.

마지막으로 e2e 12개 스위트를 모두 돌려 이 계획(T01~T04)을 마무리한다.

## Decision Summary
- D06: 코인과 같은 순수 함수 `coinMagnetVelocity`(반경 60px, 420px/s, 한 번 잡히면 계속 추적)를 아이템에도 쓴다. 새 상수는 만들지 않는다.
- D07: `POWERUP_WEIGHTS = { power: 60, shield: 15, heal: 25 }`. 구간 순서(공격→방패→회복)는 유지한다. 따라서 e2e가 강제로 넣는 난수(power 0.1, shield 0.7, heal 0.9)는 그대로 유효하다.
- 선행 조건: T03 완료(아이템 회전 없음, 28px 아이콘). T03 없이도 동작은 하지만, I03의 e2e 삽입 위치가 T03의 체크 뒤다.

## Implementation

### I01. 종류 비중
- Related Files:
  - `app/src/logic/powerups.ts` :: `POWERUP_WEIGHTS`, `pickPowerupKind` 주석; modify
  - `app/test/logic/powerups.test.ts` :: `describe('drops')`의 `pickPowerupKind` 표; modify
#### Details
- `export const POWERUP_WEIGHTS = { power: 60, shield: 15, heal: 25 } as const;`
- `pickPowerupKind` 위 주석: `/** random ∈ [0, 1): [0,0.6) power, [0.6,0.75) shield, [0.75,1) heal */`. 함수 본문은 그대로다(가중치로 계산).
- 테스트 표를 교체한다.
  ```ts
  [0, 'power'],
  [0.5999, 'power'],
  [0.6, 'shield'],
  [0.7499, 'shield'],
  [0.75, 'heal'],
  [0.999, 'heal'],
  ```
- 새 케이스: `it('drops heal more often than shield', () => expect(POWERUP_WEIGHTS.heal).toBeGreaterThan(POWERUP_WEIGHTS.shield));` — import에 `POWERUP_WEIGHTS`를 추가한다.

### I02. 아이템 자석
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `updateCoins` → `updateMagnet`(이름·시그니처 변경), `update`, `dropPowerup`; modify
  - `app/src/logic/coins.ts` :: `coinMagnetVelocity`; read-only (주석만 수정 가능: "coins and powerups")
#### Details
- 현재 메서드:
  ```ts
  /** Coins within the magnet radius home in on the ship; once caught they keep following (e.g. after a dash). */
  private updateCoins(): void {
    for (const coin of this.coins.getChildren() as Sprite[]) {
      if (!coin.active) continue;
      const caught = coin.getData('magnet') === true;
      const v = coinMagnetVelocity(coin, this.player, caught);
      if (!v) continue;
      if (!caught) {
        coin.setData('magnet', true);
        (coin.body as Phaser.Physics.Arcade.Body).setGravityY(0);
      }
      coin.setVelocity(v.vx, v.vy);
    }
  }
  ```
  다음으로 교체한다(로직은 같고 대상 그룹만 인자로 받는다).
  ```ts
  /** Pickups (coins, powerups) within the magnet radius home in on the ship; once caught they keep following (e.g. after a dash). */
  private updateMagnet(group: Phaser.Physics.Arcade.Group): void {
    for (const item of group.getChildren() as Sprite[]) {
      if (!item.active) continue;
      const caught = item.getData('magnet') === true;
      const v = coinMagnetVelocity(item, this.player, caught);
      if (!v) continue;
      if (!caught) {
        item.setData('magnet', true);
        (item.body as Phaser.Physics.Arcade.Body).setGravityY(0);
      }
      item.setVelocity(v.vx, v.vy);
    }
  }
  ```
- `update()`의 현재 순서:
  ```ts
  this.recycleOffscreen(this.enemyBullets);
  this.updateCoins();
  this.recycleOffscreen(this.powerups);
  this.recycleOffscreen(this.coins);
  ```
  `this.updateCoins();`를 다음 두 줄로 바꾼다. 나머지 순서는 유지한다.
  ```ts
  this.updateMagnet(this.coins);
  this.updateMagnet(this.powerups);
  ```
- `dropPowerup()`: `powerup.setData('kind', kind);` 다음 줄에 `powerup.setData('magnet', false); // pooled: a previously caught item must not chase the ship from the top`를 추가한다.
  - **함정:** 이 줄이 없으면 잡혔다가 먹힌 아이템이 풀에서 다시 나올 때 `magnet=true`를 그대로 가지고 있다. 그러면 화면 맨 위 보너스 드롭 자리에서 곧장 기체로 날아온다.
  - 코인은 `dropCoins`에서 이미 `setData('magnet', false)`로 리셋하고 있다.
- `grep -n "updateCoins" app/src app/e2e -r` 결과가 없어야 한다(e2e가 이 메서드를 직접 부르지 않는지 확인).

### I03. e2e · 문서
- Related Files:
  - `app/e2e/weapon-powerups.mjs`; modify
    - 삽입 위치: T03이 추가한 `t.check('item icons are upright 28px boxes', ...)` 바로 다음. T03 체크가 없으면 `// powerups: drop each kind on the player` 루프 앞.
    ```js
    // items follow the ship like coins once within 60px; far items keep falling straight
    await t.game((s) => {
      s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true));
      const orig = Math.random; Math.random = () => 0.9; // heal
      s.dropPowerup(s.player.x + 45, s.player.y - 30); // ~54px away: inside the magnet
      s.dropPowerup(60, 100);                          // far away
      Math.random = orig;
      return 1;
    });
    await t.sleep(400);
    const mag = await t.game((s) => {
      const left = s.powerups.getChildren().filter((p) => p.active);
      return { n: left.length, rest: left.map((p) => ({ x: Math.round(p.x), vx: p.body.velocity.x, magnet: p.getData('magnet') })) };
    });
    t.check('near items are pulled in, far items keep falling', mag.n === 1 && mag.rest[0].x === 60 && mag.rest[0].vx === 0 && mag.rest[0].magnet === false, mag);
    await t.game((s) => { s.powerups.getChildren().forEach((p) => p.active && p.disableBody(true, true)); return 1; });
    ```
    - 이 시점의 플레이어 위치는 파일 앞부분의 `setPosition(240, 700)`이고, 입력이 없으므로 그대로다. 회복 아이템은 체력이 가득 차 있어도 먹히며 `HP FULL` 표시만 뜬다. 이어지는 픽업 루프는 자기 아이템을 새로 떨어뜨리므로 영향이 없다.
  - `README.md` :: `## 게임 규칙` 파워업 줄; modify
    - 현재 문장 `...: P 공격, S 보호막(피격 1회 무효), H 회복(체력 +1, 최대 3)` 끝에 다음을 추가한다: ` — 비중 공격 60% · 회복 25% · 보호막 15%, 기체 60px 안에 들어오면 코인처럼 끌려옴`
    - T03이 이 줄에 아이콘 안내를 넣었으면 두 문구를 자연스럽게 한 줄로 합친다.

### I04. 통합 검증
- 계획 전체(T01 무기, T02 키, T03 아이콘, T04 자석·비중)를 e2e 12개 스위트로 검증한다.
- `combat`의 보너스 드롭 체크는 화면 위에서 떨어진 아이템의 x 좌표를 읽는다. 플레이어 근처(60px)가 아니므로 자석 영향이 없어야 한다. 실패하면 플레이어 위치를 확인한다.

## Acceptance Criteria
- [ ] 기체 60px 안의 파워업·방패·체력이 코인처럼 끌려와 먹힌다. 먼 아이템은 직진 낙하한다.
- [ ] 다시 나온(풀 재사용) 아이템이 처음부터 기체를 쫓지 않는다.
- [ ] 종류 비중이 공격 60, 방패 15, 회복 25다.
- [ ] `npm --prefix app run e2e` 12개 스위트 모두 PASS.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `npm --prefix app run e2e` — `all suites passed`

## Commit Message
```text
feat(powerups): pull items in like coins and drop heals more often than shields

Plan: 2026-12-04-items-keys-weapon
Phase: P01-items-keys-weapon
Task: T04-item-magnet-weights

- coins and powerups share one magnet update; pooled items reset their magnet flag
- kind weights P60/S15/H25 (was P60/S25/H15)
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
