# Task: T02 보스 흩뿌림 코인 자동 흡수

## Status: done

## Goal
보스를 처치하면 코인 30개가 지금처럼 튀어 오르며 흩어지고, **0.9초 뒤 거리와 관계없이 모두 기체로 빨려 들어오게** 한다. 지금은 기체 60px 안에 들어간 코인만 끌려오므로, 멀리 흩어진 코인은 놓친다.

## Decision Summary
- D02: 대상은 `dropCoins(x, y, n, scatter=true)`로 만든 코인뿐이다. 0.9초 후 자석 상태(`magnet=true`)로 강제 전환하고 속도는 기존 자석 속도 420px/s(`coinMagnetVelocity`)다. 일반 적 코인과 아이템은 그대로(60px 자석)다.
- 코인과 아이템은 `GameScene.updateMagnet(group)` 하나를 함께 쓴다(2026-12-04-items-keys-weapon T04에서 통합됨).

## Implementation

### I01. 상수
- Related Files:
  - `app/src/logic/coins.ts` :: `COIN`; modify
#### Details
- `COIN`에 필드를 추가한다(`bossGravity` 다음):
  ```ts
  /** scattered boss coins are pulled in from anywhere this long after the kill */
  bossAutoCollectDelayMs: 900,
  ```

### I02. GameScene
- Related Files:
  - `app/src/scenes/GameScene.ts` :: `dropCoins`, `updateMagnet`; modify
#### Details
- `dropCoins`: 현재 루프 안 코드는 다음과 같다.
  ```ts
  coin.setAngularVelocity(0).setData('magnet', false);
  ```
  다음 줄에 추가한다. 풀에서 재사용되는 코인은 이전 값을 그대로 가지고 있으므로 **항상 덮어써야** 한다.
  ```ts
  // pooled: always overwrite; Infinity = normal coin (60px magnet only)
  coin.setData('autoCollectAtMs', scatter ? this.run.elapsedMs + COIN.bossAutoCollectDelayMs : Infinity);
  ```
- `updateMagnet(group)`: 현재 `const caught = item.getData('magnet') === true;`를 다음으로 교체한다.
  ```ts
  const autoAt = item.getData('autoCollectAtMs') as number | undefined;
  // powerups never set autoCollectAtMs (undefined → never auto)
  const caught = item.getData('magnet') === true || (autoAt !== undefined && this.run.elapsedMs >= autoAt);
  ```
  - 나머지(`coinMagnetVelocity(item, this.player, caught)`, 처음 잡힐 때 `magnet=true` + `setGravityY(0)`, `setVelocity`)는 그대로다. `caught=true`면 `coinMagnetVelocity`가 거리 제한 없이(force) 속도를 돌려준다.

### I03. e2e
- Related Files:
  - `app/e2e/coins.mjs`; modify — `// 4. boss scatters 30` 블록의 "fly through" 부분
#### Details
- 현재(삭제 대상):
  ```js
  // fly through the scatter: coins home in and are collected
  const c0 = await t.game((s) => s.run.coins);
  for (let i = 0; i < 12; i++) {
    await t.game((s) => { const c = s.coins.getChildren().find((x) => x.active); if (c) s.player.setPosition(c.x, Math.min(780, c.y + 30)); return 1; });
    await t.sleep(150);
  }
  const c1 = await t.game((s) => s.run.coins);
  t.check('scattered boss coins are collectable', c1 - c0 >= 20, { c0, c1 });
  ```
- 교체: 플레이어는 처치 직전에 `setPosition(60, 760)`(화면 왼쪽 아래)으로 옮겨져 있고 움직이지 않는다.
  ```js
  // scattered boss coins fly in by themselves after 0.9s; the ship does not move
  const c0 = await t.game((s) => s.run.coins);
  await t.sleep(400); // ~550ms after the kill: still scattering, nothing pulled in yet
  const early = await t.game((s) => s.coins.getChildren().filter((c) => c.active && c.getData('magnet') === true).length);
  await t.sleep(2600);
  const late = await t.game((s) => ({ coins: s.run.coins, active: s.coins.countActive(true) }));
  t.check('boss coins scatter first, then are all pulled in', early === 0 && late.active === 0 && late.coins - c0 >= 25, { early, c0, late });
  ```
  - 시간 계산: 보스(대략 x=240, y≈130)에서 (60, 760)까지 약 655px이고 420px/s로 약 1.6초가 걸린다. 0.9초 지연을 더하면 약 2.5초다. 대기 시간은 처치 후 0.15 + 0.4 + 2.6 = 3.15초다.
  - 0.55초 시점에는 60px 자석 범위 안에 코인이 없어야 한다. 보스는 화면 위쪽, 기체는 왼쪽 아래에 있으므로 성립한다.
- 이어지는 `// 5. game over` 블록은 `s.run.coins = 7`로 덮어쓰므로 영향이 없다.

## Acceptance Criteria
- [ ] 보스 처치 후 코인이 흩어지는 모습이 0.9초 동안 보이고, 그 뒤 기체가 움직이지 않아도 전부 흡수된다.
- [ ] 일반 적 코인은 지금처럼 60px 안에서만 끌려온다(coins e2e 1~3번 체크 PASS).

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs coins boss-cycle` — PASS

## Commit Message
```text
feat(coins): pull scattered boss coins in from anywhere after 0.9s

Plan: 2026-12-04-ult-wave-coins-sniper
Phase: P01-ult-wave-coins-sniper
Task: T02-boss-coin-autocollect

- boss coins keep the scatter, then switch to magnet mode regardless of distance
- pooled coins always reset their auto-collect time; normal coins unchanged
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 2b8d63d
