# Task: T02 방어형 장전 공격(빨간 14px 탄) · 격분 · README · 통합 검증

## Status: done

## Goal
방어형의 공격을 다음과 같이 바꾼다.
- **장전:** 몸체 아래 빨간 구슬이 커지는 **장전 모션**을 **1.8초** 보여 준다.
- **발사:** 장전이 끝나면 기체를 향해 **빨간 14px 탄 3발**을 20° 부채꼴로 쏜다.
- **격분:** 방어막이 깨진 뒤에는 장전 **1.1초**, **5발**로 바뀐다.

지금은 느린 연보라 큰 탄을 가끔 한 발씩 쏘는 게 전부다. 위협이 없고, 보라색이 ULT 아이템과 헷갈린다. README를 갱신하고 e2e 12개 스위트로 마무리한다.

## Decision Summary
- **D02:** 탄속은 `d.enemyBulletSpeed × 1.1`이다. 화면 위(y < 0)에서는 장전 시계가 돌지 않는다(화면에 들어온 뒤부터 1.8초).
- **D02 탄 모양:** 기존 `size: 'large'` 탄(방어형 전용)의 모양을 바꾼다. 빨강 `#ff1744` + 연한 코어 `#ffcdd2`, 지름 14px, 원형 판정 반지름 6이다. 키 이름 `bullet-enemy-large`는 유지한다.
- **장전 모션:** Graphics 1개(depth 9)에 매 프레임 모든 방어형의 구슬을 그린다. 진행도 = `1 − (nextFireAtMs − now) / 장전시간`이다. 반지름 3→7, alpha 0.5→1, 흰 코어.
- **선행 조건:** T01 완료(`DEFENDER.chargeMs/rageChargeMs/shots/rageShots/spreadDeg/bulletSpeedMul`, 방어막이 깨질 때 `nextFireAtMs`를 1.1초 뒤로 당김).

## Implementation

### I01. 순수 규칙
- Related Files:
  - `app/src/logic/enemyStats.ts` :: `fanAngles`, `defenderChargeProgress`; modify
#### Details
- ```ts
  /** n angles fanned around `aim` over spreadDeg (n = 1 → [aim]). */
  export function fanAngles(n: number, aim: number, spreadDeg: number): number[] {
    if (n <= 0) return [];
    if (n === 1) return [aim];
    const spread = (spreadDeg * Math.PI) / 180;
    return Array.from({ length: n }, (_, i) => aim - spread / 2 + (i * spread) / (n - 1));
  }

  /** 0 → 1 while a defender charges toward nextFireAtMs (chargeMs long). */
  export function defenderChargeProgress(nowMs: number, nextFireAtMs: number, chargeMs: number): number {
    if (!Number.isFinite(nextFireAtMs) || chargeMs <= 0) return 0;
    return Math.min(1, Math.max(0, 1 - (nextFireAtMs - nowMs) / chargeMs));
  }
  ```

### I02. 공격
- Related Files:
  - `app/src/entities/enemies.ts` :: `updateEnemy` defender case; modify
#### Details
- defender case를 교체한다.
  ```ts
  case 'defender': {
    const enraged = !!st.shield && !st.shield.up;
    const chargeMs = enraged ? DEFENDER.rageChargeMs : DEFENDER.chargeMs;
    if (enemy.y < 0) {
      st.nextFireAtMs = now + chargeMs; // the charge only starts once it is on screen
      break;
    }
    if (now >= st.nextFireAtMs) {
      const aim = angleTo(enemy, world.player);
      for (const a of fanAngles(enraged ? DEFENDER.rageShots : DEFENDER.shots, aim, DEFENDER.spreadDeg)) {
        world.fireEnemyBullet({ x: enemy.x, y: enemy.y + 20, angleRad: a, speed: d.enemyBulletSpeed * DEFENDER.bulletSpeedMul, size: 'large' });
      }
      st.nextFireAtMs = now + chargeMs;
    }
    break;
  }
  ```
  - `spawnShip`의 `state.nextFireAtMs = now + DEFENDER.chargeMs;`(T01)는 그대로 둔다. 스폰 위치가 y=-40이라 화면에 들어올 때까지 위 분기가 계속 미룬다.
  - `fireEnemyBullet` 풀(최대 600)이 가득 차면 일부 탄이 조용히 빠진다(기존 동작).
- import: `fanAngles`

### I03. 탄 텍스처 · 장전 모션
- Related Files:
  - `app/src/scenes/BootScene.ts` :: `TEXTURES`의 `TextureKeys.EnemyBulletLarge` 항목; modify
  - `app/src/scenes/GameScene.ts` :: `fireEnemyBullet`의 `large` 분기, 필드 `defenderCharge`, `create`, `update`, `drawDefenderCharges`(신규), `endRun`; modify
#### Details
- `EnemyBulletLarge` 텍스처를 교체한다.
  ```ts
  {
    // defender shot: red, a bit thicker than other enemy bullets (14px vs 8px)
    key: TextureKeys.EnemyBulletLarge,
    width: 14,
    height: 14,
    draw: (g) => {
      g.fillStyle(COLORS.defenderCore);
      g.fillCircle(7, 7, 7);
      g.fillStyle(0xffcdd2, 1);
      g.fillCircle(7, 7, 3);
    },
  },
  ```
- `fireEnemyBullet`의 `if (spec.size === 'large')` 분기: `body.setCircle(8, 2, 2);` → `body.setCircle(6, 1, 1);`(14px 텍스처 중앙)
- 장전 모션:
  - 필드: `/** defender charge orbs, redrawn each frame */ private defenderCharge!: Phaser.GameObjects.Graphics;`
  - `create()`(`this.ultWave` 생성 근처): `this.defenderCharge = this.add.graphics().setDepth(9);`
  - `update()`: 적 업데이트 루프(`for (const enemy of this.enemies.getChildren() ...) updateEnemy(...)`) 바로 다음에 `this.drawDefenderCharges();`
  - 메서드:
    ```ts
    /** Red orb under each on-screen defender, growing until it fires. */
    private drawDefenderCharges(): void {
      const g = this.defenderCharge.clear();
      const now = this.run.elapsedMs;
      for (const e of this.enemies.getChildren() as Sprite[]) {
        if (!e.active || e.y < 0) continue;
        const st = getEnemyState(e);
        if (st.kind !== 'defender') continue;
        const enraged = !!st.shield && !st.shield.up;
        const p = defenderChargeProgress(now, st.nextFireAtMs, enraged ? DEFENDER.rageChargeMs : DEFENDER.chargeMs);
        if (p <= 0) continue;
        g.fillStyle(COLORS.defenderCore, 0.5 + 0.5 * p);
        g.fillCircle(e.x, e.y + 20, 3 + 4 * p);
        g.fillStyle(0xffffff, 0.9);
        g.fillCircle(e.x, e.y + 20, 1.5 + 1.5 * p);
      }
    }
    ```
  - `endRun()`: `this.defenderCharge.clear();`(게임오버 후 구슬이 남지 않게)
  - import: `DEFENDER`, `defenderChargeProgress`(`../logic/enemyStats`)

### I04. 테스트 · e2e · 문서
- Related Files:
  - `app/test/logic/enemyStats.test.ts`; modify
    - `fanAngles(3, 0, 20)` → `[-10°, 0, +10°]`(라디안, `toBeCloseTo`). `(1, 0.5, 20)` → `[0.5]`. `(0, …)` → `[]`. `fanAngles(5, a, 20)`의 첫·끝 차이는 20°다.
    - `defenderChargeProgress(0, 1800, 1800)=0`, `(900, 1800, 1800)=0.5`, `(1800, 1800, 1800)=1`, `(5000, 1800, 1800)=1`, `(0, Infinity, 1800)=0`
  - `app/e2e/enemies.mjs`; modify — T01 체크 다음에 추가한다.
    ```js
    // attack: 1.8s charge (orb grows) → three red 14px shots; enraged after the shield breaks → five shots
    const atk = async (breakShield) => {
      await t.page.evaluate(async (breakShield) => {
        const s = window.__SKY_GAME__.scene.getScene('Game');
        s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true));
        s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
        s.run.spawnAccumulatorMs = -1e12; s.run.nextFireAtMs = 1e12;
        const mod = await import('/src/entities/enemies.ts');
        const e = mod.spawnShip(s.world, 'defender', { x: 240, y: 200 });
        e.setVelocity(0, 0);
        if (breakShield) for (let v = 0; v < 6; v++) mod.onEnemyBulletHit(s.world, e, 1);
        window.__def = e;
      }, breakShield);
      await t.sleep(breakShield ? 600 : 1000);
      const charging = await t.game((s) => ({ bullets: s.enemyBullets.countActive(true), orb: s.defenderCharge.commandBuffer.length > 0 }));
      await t.sleep(breakShield ? 700 : 1100);
      const shots = await t.game((s) => s.enemyBullets.getChildren().filter((b) => b.active && b.texture.key === 'bullet-enemy-large').map((b) => ({ w: b.width })));
      return { charging, n: shots.length, w: shots[0]?.w };
    };
    const calm = await atk(false);
    await t.page.screenshot({ path: `${OUT}/enemies-defender-shot.png` });
    t.check('defender charges 1.8s, then fires 3 red 14px shots', calm.charging.bullets === 0 && calm.charging.orb && calm.n === 3 && calm.w === 14, calm);
    const rage = await atk(true);
    t.check('enraged defender (no shield) fires 5 shots after 1.1s', rage.charging.bullets === 0 && rage.n === 5, rage);
    await t.game((s) => { s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true)); s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true)); s.run.spawnAccumulatorMs = 0; return 1; });
    ```
    - `commandBuffer`는 Phaser Graphics의 그리기 명령 배열이다. 구슬을 그렸으면 0보다 크다.
    - 타이밍: 평시 1.0초 시점에는 발사 전(장전 1.8초), 2.1초 시점에는 1회 발사 후다(다음 발사는 3.6초). 격분은 0.6초 시점에 발사 전(1.1초), 1.3초 시점에 1회 발사 후다.
    - `onEnemyBulletHit(..., 1)`에 volleyId를 생략하면 매번 집계되므로 6번이면 방어막이 깨진다(T01 규칙).
  - `README.md` :: `## 게임 규칙` 방어형 줄(`grep -n "방어형(90초" README.md`); modify
    - `방어형(90초~): 느림, 큰 탄. 방어막 동안 피해 50%, 깨지면 125%` → `방어형(90초~): 강철 회색 몸체. 방어막이 공격 6번을 막고(링이 점점 흐려짐), 깨지면 본체는 2번에 격추(무기 상관없이 한 번 쏜 것 = 1번). 1.8초 장전 후 빨간 굵은 탄 3갈래, 방어막이 깨지면 격분해 1.1초마다 5갈래`

### I05. 통합 검증
- e2e 12개 스위트를 백그라운드와 로그 파일로 돌린다. 소스를 고친 직후라면 몇 초 기다린 뒤 실행한다(Vite 리로드와 겹치는 것을 피하기 위해).
- 특히 확인할 것:
  - `boss-fortress`의 P2 방어형 소환과 fps
  - `combat` 통합 스트레스 FPS(방어형 탄이 늘어남)
  - `mines`의 "all ship kinds appear"
- 무작위 출현 때문에 가끔 실패하는 기존 4건이 실패하면 해당 스위트만 다시 돌려 확인하고 보고한다.

## Acceptance Criteria
- [ ] 방어형은 화면에 들어온 뒤 1.8초 동안 빨간 구슬이 커지는 장전 모션을 보이고, 기체 방향으로 빨간 14px 탄 3발을 부채꼴로 쏜다.
- [ ] 방어막이 깨지면 1.1초 장전, 5발로 격분한다.
- [ ] 보라색 탄이 더 이상 없다(보라는 ULT 아이템 전용).
- [ ] README가 새 방어형 규칙을 설명한다.
- [ ] e2e 12개 스위트 PASS, FPS 기준 유지.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180) `node app/e2e/run-all.mjs > <scratchpad>/e2e-all.log 2>&1`(백그라운드) — `all suites passed`
- 스크린샷 `enemies-defender-shot.png` 육안 확인(회색 몸체, 흐려지는 링, 빨간 탄)

## Commit Message
```text
feat(enemies): defenders charge for 1.8s and fire three red heavy shots, five when enraged

Plan: 2026-12-05-defender-upgrade
Phase: P01-defender-upgrade
Task: T02-charged-attack

- a red orb grows under the defender while it charges; the charge starts once it is on screen
- 14px red shots replace the purple ones; without its shield it charges 1.1s and fires five
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
