# Task: T05 1차 보스 처치 후 레이저 저격형 사방 등장

## Status: done

## Goal
1차 보스를 잡은 뒤(`run.bossesDefeated ≥ 1`), 레이저 저격형이 **위·왼쪽·오른쪽·아래** 가장자리 중 하나(각 1/4)에서 나타나게 한다. 조준선 0.5초 뒤 **기체를 향해** 레이저를 쏘고, 3회 쏜 뒤 자기 가장자리 쪽으로 빠진다. 아래에서 위로 쏘는 레이저도 나온다. 1차 보스를 잡기 전에는 지금처럼 위에서만 나온다.

## Decision Summary
- **D05(2026-12-07):** 모든 레이저 저격형은 몸 중심이 **화면 끝에서 24px 안쪽**에 멈춘다(`SNIPER.edgeInset = 24`). 1차 처치 전 위쪽도 포함한다.
  - 위: x ∈ [60, 420], y = 24(기존 60~140에서 변경)
  - 좌·우: x = 24 / 456, y ∈ [120, 680]
  - 아래: x ∈ [60, 420], y = 776
- 조준·조준선·빔 타이밍은 기존 레이저 경로(`angleTo(enemy, player)`)를 그대로 쓴다.
- **난수 순서 호환:** 1차 처치 전에는 추가 난수를 쓰지 않는다. 그래서 기존 e2e의 스텁 순서 `[위치, 모드, 방향]`이 그대로 맞는다. 처치 후 레이저일 때만 방향 난수를 1번 더 쓴다.

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/sniper.ts` :: `EdgeSide`, `pickLaserSide`(신규); modify
#### Details
- `export type EdgeSide = 'top' | 'left' | 'right' | 'bottom';`
- ```ts
  /** After the first boss: laser snipers enter from any edge (quarters: top, left, right, bottom). */
  export function pickLaserSide(random: number): EdgeSide {
    if (random < 0.25) return 'top';
    if (random < 0.5) return 'left';
    if (random < 0.75) return 'right';
    return 'bottom';
  }
  ```
- `pickEdgeSide`(edge 모드용, 도달 불가 경로)는 그대로 둔다.

### I02. World · 저격형
- Related Files:
  - `app/src/entities/world.ts` :: `World.bossesDefeated`; modify — `/** bosses killed this run (stage-dependent enemy behaviour) */ bossesDefeated(): number;`
  - `app/src/scenes/GameScene.ts` :: `this.world = {...}`; modify — `bossesDefeated: () => this.run.bossesDefeated,`
  - `app/src/entities/sniper.ts` :: `initSniper`, `updateSniper`(leave 단계); modify
#### Details
- `initSniper` 앞부분:
  ```ts
  const mode = pickSniperMode(Math.random());
  let side: EdgeSide = mode === 'edge' ? pickEdgeSide(Math.random()) : 'top';
  // after the first boss, laser snipers may come from any edge (one extra random only then: stubbed sequences stay valid)
  if (mode === 'laser' && world.bossesDefeated() >= 1) side = pickLaserSide(Math.random());
  ```
  - `const side` → `let side`. import에 `pickLaserSide`, `type EdgeSide`를 추가한다.
- 위치 분기의 마지막 `else`(non-edge, 현재 위에서 등장)를 다음으로 교체한다.
  ```ts
  } else if (side === 'left' || side === 'right') {
    const y = Phaser.Math.Between(120, 680);
    const edgeX = side === 'left' ? -20 : GAME_WIDTH + 20;
    start = { x: edgeX, y };
    target = { x: side === 'left' ? SNIPER.edgeInset : GAME_WIDTH - SNIPER.edgeInset, y };
  } else if (side === 'bottom') {
    const x = Phaser.Math.Between(60, GAME_WIDTH - 60);
    start = { x, y: GAME_HEIGHT + 20 };
    target = { x, y: GAME_HEIGHT - SNIPER.edgeInset };
  } else {
    const x = Phaser.Math.Between(60, GAME_WIDTH - 60);
    start = { x, y: -20 };
    target = { x, y: SNIPER.edgeInset }; // was 60..140: stay at the edge instead of entering the field
  }
  ```
  - `SNIPER`(`app/src/logic/sniper.ts`)에 `edgeInset: 24,`를 추가한다.
  - 위쪽 위치에서 `Phaser.Math.Between(60, 140)` 호출이 없어지지만, `Phaser.Math.Between`은 `Math.random`이 아니라 Phaser 자체 난수를 쓴다. 그래서 e2e 스텁 순서에는 영향이 없다.
  - 앞쪽 `mode === 'edge'` 분기 세 개는 그대로 둔다. 레이저 모드에서는 `mode === 'edge'` 조건이 거짓이라 위 분기로 온다.
  - import: `GAME_HEIGHT`(`../config/constants`)
- `updateSniper`의 leave 단계를 교체한다. 자기 가장자리 쪽으로 빠진다.
  ```ts
  } else if (phase === 'leave') {
    const v = SNIPER.exitSpeed;
    if (sn.side === 'left') enemy.setVelocity(-v, 0);
    else if (sn.side === 'right') enemy.setVelocity(v, 0);
    else if (sn.side === 'bottom') enemy.setVelocity(0, v);
    else enemy.setVelocity(0, -v);
  ```
  - edge 모드의 `side === 'top'`은 기존과 같이 위로 빠진다.
- `GameScene.recycleOffscreen`은 화면 밖 40px(위는 80px)에서 회수한다. 시작 위치(±20)는 그 안이라 바로 회수되지 않는다.
- **알아둘 점:** 아래쪽 저격형(y=770)은 기체 이동 범위 안에 있다. 몸통에 부딪히면 기존 규칙대로 피격된다(저격형은 무적, 그대로 남음). 3회 쏜 뒤 아래로 빠진다.

### I03. 테스트 · e2e
- Related Files:
  - `app/test/logic/sniper.test.ts`; modify — `pickLaserSide`: `0 → top`, `0.3 → left`, `0.6 → right`, `0.9 → bottom`, `0.2499 → top`, `0.75 → bottom`
  - `app/e2e/sniper.mjs`; modify — 파일 끝 `await t.finish()` 앞에 추가한다.
    ```js
    // after the first boss: laser snipers enter from any edge and aim at the ship
    const edges = {};
    for (const [side, r] of [['top', 0.1], ['left', 0.3], ['right', 0.6], ['bottom', 0.9]]) {
      await setup();
      const st = await t.page.evaluate(async (r) => {
        const s = window.__SKY_GAME__.scene.getScene('Game');
        s.run.bossesDefeated = 1;
        const orig = Math.random; const seq = [0.5, 0.9, r]; let i = 0;
        Math.random = () => (i < seq.length ? seq[i++] : orig());
        const mod = await import('/src/entities/enemies.ts');
        const e = mod.spawnShip(s.world, 'sniper');
        Math.random = orig;
        window.__sn = e;
        return { mode: e.getData('state').sniper.mode, side: e.getData('state').sniper.side };
      }, r);
      await t.sleep(1000);
      edges[side] = await t.game((s) => ({ mode: window.__sn.getData('state').sniper.mode, side: window.__sn.getData('state').sniper.side, x: Math.round(window.__sn.x), y: Math.round(window.__sn.y), tel: s.hazards.telegraphs.length }));
      if (side === 'bottom') await t.page.screenshot({ path: `${OUT}/sniper-bottom.png` });
    }
    await t.game((s) => { s.run.bossesDefeated = 0; return 1; });
    t.check('after boss 1, laser snipers come from all four edges and telegraph at the ship',
      edges.top.side === 'top' && edges.top.y === 24
      && edges.left.side === 'left' && edges.left.x === 24
      && edges.right.side === 'right' && edges.right.x === 456
      && edges.bottom.side === 'bottom' && edges.bottom.y === 776
      && Object.values(edges).every((e) => e.mode === 'laser' && e.tel >= 1), edges);
    ```
    - `setup()`은 이 파일의 기존 헬퍼다(적·탄 정리, 스폰 정지, 무적, 플레이어 (240, 600)).
    - 0.6초 등장 + 0.3초 정렬이 끝나면 조준선이 뜬다. 1.0초 시점에는 조준선이 1개 이상이다.
  - `README.md` :: 저격형 줄; modify — `조준선 0.5초 예고 후 레이저로 저격(2초 간격), 3회 후 퇴장` 뒤에 `. 1차 보스를 잡은 뒤에는 위·왼쪽·오른쪽·아래 사방에서 나타나 기체를 조준`을 추가한다.

## Acceptance Criteria
- [ ] 1차 보스를 잡기 전에는 레이저 저격형이 위에서만 나오고, 화면 끝에서 24px 안쪽(y=24)에 멈춘다.
- [ ] 1차 보스를 잡은 뒤에는 위·좌·우·아래에서 무작위로 나와 기체를 조준해 쏘고, 자기 가장자리로 빠진다.
- [ ] 기존 저격형 e2e(레이저 1회 피격, 조준선 취소, 3회 후 퇴장, 무적)가 그대로 PASS한다.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs sniper ultimate enemies` — PASS

## Commit Message
```text
feat(sniper): after the first boss, laser snipers enter from any edge and aim at the ship

Plan: 2026-12-07-dragon-integration
Phase: P01-dragon-integration
Task: T05-laser-sniper-edges

- top/left/right/bottom (1/4 each) once bossesDefeated >= 1; they exit toward their own edge
- no extra random before the first boss, so stubbed sequences keep working
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: c9de8cf
