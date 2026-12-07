# Task: T01 방어형 방어막 3번 · 본체 1번(압박 4.0 이상 2번 + 5갈래 반격)

## Status: done

## Goal
방어형(탱커)이 방어막으로 공격을 **3번** 막고, 방어막이 깨지면 본체는 **1번**에 격추되게 한다. 지금은 6번 + 2번이라 너무 오래 버틴다(사용자 요청).
- **난이도(압박) 4.0 이상에서 나온 방어형**은 본체가 **2번**을 버틴다. 방어막이 깨지는 순간 **5갈래 사격을 바로** 쏜다(사용자 추가 요청: "난이도 4.0 이상일 때 쉴드 3에 본체 2로 해서 5갈래 사격이 나오게").

## Decision Summary
- **D01(2026-12-07):** 일제사격 1번 = 1번 규칙(`volleyId`)은 그대로다.
- **D04(2026-12-07, 사용자 추가):**
  - 스폰 시점 압박 `d.pressure ≥ 4.0`이면 본체 2번, 미만이면 1번이다. 스폰 순간에 정하고 이후 압박이 바뀌어도 그대로다.
  - **본체 2번인 방어형:** 방어막이 깨지는 순간 `nextFireAtMs = now`로 바로 5갈래(`rageShots`)를 쏘고, 이후 1.1초(`rageChargeMs`)마다 5갈래를 쏜다.
    - 플레이어 연사 간격은 140~250ms라, 기존처럼 1.1초를 기다리면 본체 2번도 그 전에 깨진다. 그래서 즉시 반격하게 해야 5갈래가 실제로 보인다.
  - **본체 1번인 방어형:** 기존 규칙 그대로 `min(nextFireAtMs, now + 1.1s)`다. 대개 그 전에 죽으므로 5갈래는 거의 나오지 않는다(의도).
  - 압박 4.0은 1차 처치 후 일정에서 처치 23초 뒤쯤부터(3.8 → 4.7 램프 중 약 28.7초 지점), 2차 이후 보스전(4.2+)과 3차부터(+0.8) 대부분 구간에 해당한다.
- 링 텍스처는 방어막 남은 수(3·2·1·0)에 맞춰 4장으로 줄인다. 쓰지 않는 S3·S4·S5 키는 삭제한다.

## Implementation

### I01. 규칙
- Related Files:
  - `app/src/logic/enemyStats.ts` :: `DEFENDER`, `DefenderShield` 주석, `defenderVolleyHit` 주석, `defenderRingAlpha` 주석; modify
#### Details
- `DEFENDER.shieldHits: 6` → `3`, `DEFENDER.bodyHits: 2` → `1`
- `DEFENDER`에 추가한다:
  ```ts
  /** from this spawn pressure on, the body takes 2 hits and fires 5 at once when the shield breaks */
  toughPressure: 4.0,
  toughBodyHits: 2,
  ```
- `createDefenderShield`에 압박 인자를 받는다(기본값 0 → 기존 호출·테스트 호환):
  ```ts
  export function createDefenderShield(pressure = 0): DefenderShield {
    const bodyHits = pressure >= DEFENDER.toughPressure ? DEFENDER.toughBodyHits : DEFENDER.bodyHits;
    return { up: true, hitsLeft: DEFENDER.shieldHits, bodyHitsLeft: bodyHits, lastVolleyId: null };
  }
  ```
- 방어막이 깨질 때 다음 사격 시각(순수 함수, 신규):
  ```ts
  /** Shield just broke: tough defenders (2 body hits left) fire their 5-way volley right away; others charge 1.1s as before. */
  export function defenderFireAtOnBreak(nowMs: number, nextFireAtMs: number, bodyHitsLeft: number): number {
    return bodyHitsLeft >= DEFENDER.toughBodyHits ? nowMs : Math.min(nextFireAtMs, nowMs + DEFENDER.rageChargeMs);
  }
  ```
- 주석:
  - `hitsLeft`: `/** shield blocks left (3 → 0) */`
  - `bodyHitsLeft`: `/** body hits left once the shield is gone (1 → 0; 2 → 0 for tough defenders) */`
  - `defenderVolleyHit` 문서: `The shield blocks fully; afterwards the body dies on its 2nd hit.` → `The shield blocks 3 volleys; afterwards the body dies after bodyHitsLeft hits (1, or 2 when tough).`
  - `defenderVolleyHit` 본문은 이미 `bodyHitsLeft`를 1씩 줄이고 0이면 `dead`이므로 고치지 않는다.
  - `defenderRingAlpha`: `/** Ring opacity for the remaining shield blocks: 3 → 0.9, 2 → ~0.68, 1 → ~0.47; 0 = no ring. */`
- `defenderRingAlpha`의 식(`0.25 + 0.65 × min(h, shieldHits) / shieldHits`)은 그대로 둔다. `shieldHits`를 따라 3 → 0.9, 2 → 0.6833, 1 → 0.4667이 된다.

### I02. 텍스처
- Related Files:
  - `app/src/config/keys.ts` :: `TextureKeys.EnemyDefenderS3/S4/S5`; modify — 세 키를 삭제한다(`EnemyDefenderS2`, `EnemyDefenderS1`, `EnemyDefenderBroken`, `EnemyDefender`는 유지).
  - `app/src/scenes/BootScene.ts` :: `TEXTURES`의 방어형 항목; modify
  - `app/src/entities/enemies.ts` :: `DEFENDER_TEXTURES`; modify
#### Details
- `BootScene`:
  ```ts
  defenderTexture(TextureKeys.EnemyDefender, defenderRingAlpha(3)),
  defenderTexture(TextureKeys.EnemyDefenderS2, defenderRingAlpha(2)),
  defenderTexture(TextureKeys.EnemyDefenderS1, defenderRingAlpha(1)),
  defenderTexture(TextureKeys.EnemyDefenderBroken, 0), // same size: swapping keeps the body
  ```
  - 기존 `defenderRingAlpha(6)`, `S5`, `S4`, `S3` 줄을 지운다.
- `enemies.ts`:
  ```ts
  /** index = shield blocks left (0 = broken) */
  const DEFENDER_TEXTURES = [
    TextureKeys.EnemyDefenderBroken, TextureKeys.EnemyDefenderS1, TextureKeys.EnemyDefenderS2, TextureKeys.EnemyDefender,
  ] as const;
  ```
  - 길이(4) = `DEFENDER.shieldHits + 1`이다. `onEnemyBulletHit`의 `DEFENDER_TEXTURES[st.shield.hitsLeft]`는 그대로 둔다.
- 삭제 확인: `grep -rn "EnemyDefenderS[345]\|enemy-defender-s[345]" app/src app/test app/e2e`가 비어야 한다.

### I02-2. 스폰 · 피격 연결
- Related Files:
  - `app/src/entities/enemies.ts` :: `spawnShip`의 defender 분기, `onEnemyBulletHit`; modify
#### Details
- `spawnShip`의 defender 분기(현재 `state.shield = createDefenderShield();`):
  ```ts
  state.shield = createDefenderShield(d.pressure); // spawn pressure >= 4.0: 2 body hits + instant 5-way on break
  ```
  - `d`는 같은 함수 위쪽의 `const d = world.difficulty();`다.
- `onEnemyBulletHit`(현재 `if (r.shieldBroke) st.nextFireAtMs = Math.min(st.nextFireAtMs, world.now() + DEFENDER.rageChargeMs); // enrage sooner`):
  ```ts
  if (r.shieldBroke) st.nextFireAtMs = defenderFireAtOnBreak(world.now(), st.nextFireAtMs, st.shield.bodyHitsLeft); // tough: 5-way right away
  ```
  - import에 `defenderFireAtOnBreak`를 추가한다.
  - `updateEnemy`의 defender 분기는 고치지 않는다. 다음 프레임에 `now >= nextFireAtMs`이고 `enraged`(방어막 없음)이므로 5갈래를 쏘고, 다음 사격은 `now + rageChargeMs`다.
  - 방어형이 아직 화면 위(`enemy.y < 0`)면 기존 규칙대로 장전이 다시 시작된다. 화면 위의 방어형은 맞지 않으므로 실제로는 생기지 않는다.

### I03. 테스트 · e2e · 문서
- Related Files:
  - `app/test/logic/enemyStats.test.ts` :: `describe('defender shield')`; modify
    - `starts with 3 blocks and 1 body hit`: `createDefenderShield()` → `{ up: true, hitsLeft: 3, bodyHitsLeft: 1, lastVolleyId: null }`
    - `blocks 3 different volleys, breaking on the 3rd`: `v` 1..3, `shieldBroke === (v === 3)`, 끝에 `up false`, `hitsLeft 0`
    - `counts one volley once`: `again.shield.hitsLeft` → `2`
    - `counts every call without a volley id`: 두 번째 호출 후 `hitsLeft` → `1`
    - `dies on the 1st body hit after the shield`: v 1..3으로 깬 뒤 `defenderVolleyHit(shield, 4).dead === true`
    - `tough defenders (pressure >= 4.0) take 2 body hits`:
      - `createDefenderShield(4.0).bodyHitsLeft === 2`, `createDefenderShield(3.99).bodyHitsLeft === 1`, `createDefenderShield().bodyHitsLeft === 1`
      - `createDefenderShield(4.7)`을 v 1..3으로 깬 뒤 v4 → `dead false`, v5 → `dead true`
    - `fires at once on break only when tough`:
      - `defenderFireAtOnBreak(1000, 5000, 2) === 1000`
      - `defenderFireAtOnBreak(1000, 5000, 1) === 2100`
      - `defenderFireAtOnBreak(1000, 1500, 1) === 1500`
    - import에 `defenderFireAtOnBreak`를 추가한다.
    - `fades the ring as blocks are used`: `(3) ≈ 0.9`, `(1) ≈ 0.4667`(`toBeCloseTo(0.467, 3)`), `(0) === 0`, `for (let h = 3; h > 1; h -= 1)` 단조 증가
  - `app/e2e/enemies.mjs`; modify
    - 23행 주석: `// defender: the shield blocks 3 volleys (ring fades), then the body dies on its 1st hit; one volley counts once`
    - 34행 루프: `for (let v = 2; v <= 6; v++)` → `for (let v = 2; v <= 3; v++)`
    - 36·37행: `const body1 = mod.onEnemyBulletHit(s.world, e, 1, 4);`만 남기고 `body2` 줄을 지운다. 반환에서도 `body2`를 뺀다.
    - 체크:
      ```js
      t.check('defender: 3 volleys on the shield (ring fades), then dies on the 1st body hit', def.afterSame === 2 && def.same.every((x) => x === false)
        && def.texes.join() === 'enemy-defender,enemy-defender-s1,enemy-defender-broken'
        && !def.broken.up && def.body1 === true, def);
      ```
      - `texes`는 시작(`enemy-defender`) + v2(1개 남음 → `s1`) + v3(0 → `broken`)이다. v1은 `same` 단계에서 이미 `s2`가 되지만 `texes`에 넣지 않는다(기존과 같은 방식).
    - 44행 주석 `// real weapon: Lv13 five piercing crescents per volley still need 6 + 2 volleys` → `still need 3 + 1 volleys`
    - 새 체크(실사격 체크 앞): 압박 4.0 이상 방어형은 깨지는 순간 5갈래, 본체 2번.
      ```js
      const tough = await t.page.evaluate(async () => {
        const s = window.__SKY_GAME__.scene.getScene('Game');
        s.enemies.getChildren().forEach((x) => x.active && x.disableBody(true, true));
        s.enemyBullets.getChildren().forEach((b) => b.active && b.disableBody(true, true));
        s.run.health.invincibleUntilMs = 1e12;
        const mod = await import('/src/entities/enemies.ts');
        const orig = s.world.difficulty;
        s.world.difficulty = () => ({ ...orig(), pressure: 4.2 });
        const e = mod.spawnShip(s.world, 'defender', { x: 240, y: 200 });
        s.world.difficulty = orig;
        e.setVelocity(0, 0);
        const st = e.getData('state');
        st.nextFireAtMs = s.run.elapsedMs + 60000; // not charging yet
        const bodyHits = st.shield.bodyHitsLeft;
        for (let v = 1; v <= 3; v++) mod.onEnemyBulletHit(s.world, e, 99, 1000 + v);
        window.__tough = e;
        return { bodyHits, fireIn: Math.round(st.nextFireAtMs - s.run.elapsedMs) };
      });
      await t.sleep(150);
      const toughShot = await t.game((s) => {
        const big = s.enemyBullets.getChildren().filter((b) => b.active && b.texture.key === 'bullet-enemy-large').length;
        const mod = window.__tough;
        return { big, alive: mod.active };
      });
      const toughHits = await t.page.evaluate(async () => {
        const s = window.__SKY_GAME__.scene.getScene('Game');
        const mod = await import('/src/entities/enemies.ts');
        const e = window.__tough;
        const b1 = mod.onEnemyBulletHit(s.world, e, 1, 1004);
        const b2 = mod.onEnemyBulletHit(s.world, e, 1, 1005);
        e.disableBody(true, true);
        return { b1, b2 };
      });
      t.check('pressure >= 4.0 defender: 5-way right when the shield breaks, body takes 2 hits', tough.bodyHits === 2 && tough.fireIn <= 0 && toughShot.big === 5 && toughShot.alive && toughHits.b1 === false && toughHits.b2 === true, { tough, toughShot, toughHits });
      ```
      - 큰 탄 텍스처 키는 실행 전에 `grep -n "EnemyBulletLarge" app/src/config/keys.ts`로 확인한다(`bullet-enemy-large`가 아니면 그 값으로 바꾼다).
      - `world.difficulty`는 `GameScene`이 만든 객체의 함수 속성이라 잠시 바꿔 끼울 수 있다.
    - 실사격 체크(`Lv13 needs several volleys (alive at 0.7s, dead by 2.2s)`)는 그대로 둔다(이 시점 압박은 4.0 미만이라 본체 1번). 4번 사격이면 0.7초엔 살아 있고 2.2초엔 죽는다. 0.7초에 이미 죽어 실패하면 첫 샘플을 `t.sleep(600)`으로 당긴다.
  - `README.md` 52행(방어형 줄); modify — `방어막이 공격 6번을 막고(링이 점점 흐려짐), 깨지면 본체는 2번에 격추` → `방어막이 공격 3번을 막고(링이 점점 흐려짐), 깨지면 본체는 1번에 격추(난이도 4.0 이상에서 나온 방어형은 본체 2번, 방어막이 깨지는 순간 5갈래 반격)`

## Acceptance Criteria
- [ ] 방어형이 서로 다른 일제사격 3번을 막고, 4번째 사격에 죽는다.
- [ ] 링이 3 → 2 → 1 → 깨짐 단계로 흐려진다.
- [ ] 압박 4.0 이상에서 나온 방어형은 본체가 2번을 버티고, 방어막이 깨지는 순간 5갈래를 쏜다. 이후 1.1초마다 5갈래.

## Validation
- `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; npm --prefix app test && npm --prefix app run build` — PASS
- (dev 서버 5180, 수정 후 몇 초 대기) `node app/e2e/run-all.mjs enemies` — PASS

## Commit Message
```text
feat(enemies): defenders block 3 volleys and die on the next body hit

Plan: 2026-12-07-defender-sniper-cap
Phase: P01-defender-sniper-cap
Task: T01-defender-3-1

- shield 6 -> 3, body 2 -> 1; ring textures trimmed to 3/2/1/broken
- defenders spawned at pressure >= 4.0 take 2 body hits and fire their 5-way volley the moment the shield breaks
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
